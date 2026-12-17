import { SalaryComponentBasis } from '../common/enums/salary-component-basis.enum.js';
import { SalaryComponentKind } from '../common/enums/salary-component-kind.enum.js';

/**
 * One named line of a salary: what the money is for, whether it adds or takes,
 * and how its amount is worked out. The accountant's numbers come in here as
 * they are, so the app never guesses a tax or insurance rate of its own.
 */
export interface SalaryComponent {
  /** What the line is called, such as "Social insurance". */
  name: string;
  kind: SalaryComponentKind;
  basis: SalaryComponentBasis;
  /** An amount in the company currency, or a percentage of the basic salary. */
  value: number;
}

/** A component with the money it comes to on one basic salary. */
export interface ResolvedSalaryComponent extends SalaryComponent {
  amount: number;
  /** The working, for the payslip: `11% of basic`, or empty for an amount. */
  detail: string;
}

export const MAX_COMPONENTS = 30;
export const MAX_COMPONENT_NAME = 60;
export const MAX_PERCENT = 100;

export function roundMoney(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/** `11%`, `7.5%`: a percentage without a trailing `.0`. */
export function percentLabel(value: number) {
  return `${Number(value.toFixed(2))}%`;
}

/** What one component comes to on a basic salary, rounded to the cent. */
export function componentAmount(
  component: Pick<SalaryComponent, 'basis' | 'value'>,
  basicSalary: number,
) {
  if (!Number.isFinite(component.value) || component.value <= 0) return 0;
  if (component.basis === SalaryComponentBasis.PERCENT_OF_BASIC) {
    return roundMoney((basicSalary * component.value) / 100);
  }
  return roundMoney(component.value);
}

export function componentDetail(
  component: Pick<SalaryComponent, 'basis' | 'value'>,
) {
  return component.basis === SalaryComponentBasis.PERCENT_OF_BASIC
    ? `${percentLabel(component.value)} of basic`
    : '';
}

/** The salary's components with their amounts on one basic salary. */
export function resolveComponents(
  basicSalary: number,
  components: readonly SalaryComponent[] | null | undefined,
): ResolvedSalaryComponent[] {
  const basic = Number.isFinite(basicSalary) ? basicSalary : 0;

  return (components ?? []).map((component) => ({
    name: component.name,
    kind: component.kind,
    basis: component.basis,
    value: component.value,
    amount: componentAmount(component, basic),
    detail: componentDetail(component),
  }));
}

/** What the earning and the deduction components come to. */
export function componentTotals(
  components: readonly Pick<
    ResolvedSalaryComponent,
    'kind' | 'amount'
  >[],
) {
  let earnings = 0;
  let deductions = 0;

  for (const component of components) {
    if (component.kind === SalaryComponentKind.EARNING) {
      earnings += component.amount;
    } else {
      deductions += component.amount;
    }
  }

  return {
    earnings: roundMoney(earnings),
    deductions: roundMoney(deductions),
  };
}

/**
 * The two figures a salary had before components existed, read as the lines
 * they always stood for. A record written before this change keeps the same
 * net pay, and the admin can rename or split the lines afterwards.
 */
export function componentsFromTotals(
  allowances: number,
  deductions: number,
): SalaryComponent[] {
  const components: SalaryComponent[] = [];

  if (Number.isFinite(allowances) && allowances > 0) {
    components.push({
      name: 'Allowances',
      kind: SalaryComponentKind.EARNING,
      basis: SalaryComponentBasis.FIXED,
      value: roundMoney(allowances),
    });
  }
  if (Number.isFinite(deductions) && deductions > 0) {
    components.push({
      name: 'Deductions on record',
      kind: SalaryComponentKind.DEDUCTION,
      basis: SalaryComponentBasis.FIXED,
      value: roundMoney(deductions),
    });
  }

  return components;
}

/** Trimmed names and plain numbers, ready to store. */
export function normalizeComponents(
  components: readonly SalaryComponent[] | null | undefined,
): SalaryComponent[] {
  return (components ?? []).map((component) => ({
    name: String(component.name ?? '').trim(),
    kind: component.kind,
    basis: component.basis,
    value: roundMoney(Number(component.value)),
  }));
}

/**
 * What is wrong with a list of components, in words, or null when nothing is.
 * A name has to say what the line is for, a percentage cannot pass 100, and
 * two lines with the same name would print twice on the payslip for no reason.
 */
export function componentProblem(
  components: readonly SalaryComponent[],
): string | null {
  if (components.length > MAX_COMPONENTS) {
    return `A salary can hold ${MAX_COMPONENTS} components at most`;
  }

  const seen = new Set<string>();

  for (const component of components) {
    const name = component.name.trim();
    if (!name) return 'Every salary component needs a name';
    if (name.length > MAX_COMPONENT_NAME) {
      return `"${name.slice(0, MAX_COMPONENT_NAME)}…" is longer than ${MAX_COMPONENT_NAME} characters`;
    }
    if (!Number.isFinite(component.value) || component.value < 0) {
      return `Enter an amount of 0 or more for "${name}"`;
    }
    if (
      component.basis === SalaryComponentBasis.PERCENT_OF_BASIC &&
      component.value > MAX_PERCENT
    ) {
      return `"${name}" cannot be more than ${MAX_PERCENT}% of the basic salary`;
    }

    const key = name.toLowerCase();
    if (seen.has(key)) return `Two salary components are both called "${name}"`;
    seen.add(key);
  }

  return null;
}

/** `Social insurance (11% of basic)`, for an audit entry or a log line. */
export function describeComponent(
  component: Pick<SalaryComponent, 'name' | 'kind' | 'basis' | 'value'>,
) {
  const sign = component.kind === SalaryComponentKind.EARNING ? '+' : '-';
  const amount =
    component.basis === SalaryComponentBasis.PERCENT_OF_BASIC
      ? percentLabel(component.value)
      : String(roundMoney(component.value));

  return `${component.name} ${sign}${amount}`;
}
