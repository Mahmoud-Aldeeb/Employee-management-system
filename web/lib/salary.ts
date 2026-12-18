import { ENGLISH_DISPLAY, type Display } from '@/lib/i18n/display';
import type { MessageKey } from '@/lib/i18n/messages/en';
import type {
  ResolvedSalaryComponent,
  SalaryComponent,
  SalaryComponentKind,
} from "@/types";

/**
 * The arithmetic behind a salary's named lines. The server works the same
 * amounts out when it stores a payslip; this copy is what lets the admin see
 * what a line comes to while typing it.
 */

/** The names the app itself gives the two lines a salary had before components. */
const BUILT_IN_NAMES: Record<string, MessageKey> = {
  Allowances: 'salary.allowances',
  'Deductions on record': 'salary.deductions',
};

/**
 * A line's name as the screen should write it. The app's own two lines are
 * translated, so an Arabic payslip does not carry an English row; a name an
 * admin typed is left exactly as they typed it.
 */
export function componentName(
  name: string,
  display: Display = ENGLISH_DISPLAY,
) {
  const key = BUILT_IN_NAMES[name];
  return key ? display.t(key) : name;
}

export function roundMoney(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/** `11%`, `7.5%`: a percentage without a trailing `.0`. */
export function percentLabel(value: number) {
  return `${Number(value.toFixed(2))}%`;
}

export function componentAmount(
  component: Pick<SalaryComponent, "basis" | "value">,
  basicSalary: number,
) {
  if (!Number.isFinite(component.value) || component.value <= 0) return 0;
  if (component.basis === "PERCENT_OF_BASIC") {
    return roundMoney((basicSalary * component.value) / 100);
  }
  return roundMoney(component.value);
}

export function componentDetail(
  component: Pick<SalaryComponent, "basis" | "value">,
) {
  return component.basis === "PERCENT_OF_BASIC"
    ? `${percentLabel(component.value)} of basic`
    : "";
}

export interface SalaryTotals {
  earnings: number;
  deductions: number;
  netSalary: number;
}

/** What a basic salary plus its lines comes to. */
export function salaryTotals(
  basicSalary: number,
  components: readonly Pick<SalaryComponent, "kind" | "basis" | "value">[],
): SalaryTotals {
  const basic = Number.isFinite(basicSalary) ? basicSalary : 0;
  let earnings = 0;
  let deductions = 0;

  for (const component of components) {
    const amount = componentAmount(component, basic);
    if (component.kind === "EARNING") earnings += amount;
    else deductions += amount;
  }

  const rounded = {
    earnings: roundMoney(earnings),
    deductions: roundMoney(deductions),
  };

  return {
    ...rounded,
    netSalary: roundMoney(basic + rounded.earnings - rounded.deductions),
  };
}

/** Only the figures the server stores, without the amounts worked out here. */
export function toStoredComponents(
  components: readonly SalaryComponent[] | undefined,
): SalaryComponent[] {
  return (components ?? []).map((component) => ({
    name: component.name.trim(),
    kind: component.kind,
    basis: component.basis,
    value: component.value,
  }));
}

/** The two lines a salary written before components stands for. */
export function legacyComponents(
  allowances: number,
  deductions: number,
): SalaryComponent[] {
  const components: SalaryComponent[] = [];

  if (allowances > 0) {
    components.push({
      name: "Allowances",
      kind: "EARNING",
      basis: "FIXED",
      value: allowances,
    });
  }
  if (deductions > 0) {
    components.push({
      name: "Deductions on record",
      kind: "DEDUCTION",
      basis: "FIXED",
      value: deductions,
    });
  }

  return components;
}

/** The lines of one side of the pay, in the order they were entered. */
export function linesOfKind(
  components: readonly SalaryComponent[],
  kind: SalaryComponentKind,
) {
  return components.filter((component) => component.kind === kind);
}

/** The first problem with a list of lines, in words, or null when it is fine. */
export function componentProblem(
  components: readonly SalaryComponent[],
  display: Display = ENGLISH_DISPLAY,
): string | null {
  const { t } = display;
  const seen = new Set<string>();

  for (const component of components) {
    const name = component.name.trim();
    if (!name) return t('salaryLine.error.name');
    if (name.length > 60) return t('salaryLine.error.tooLong');
    if (!Number.isFinite(component.value) || component.value < 0) {
      return t('salaryLine.error.amount', { name });
    }
    if (component.basis === "PERCENT_OF_BASIC" && component.value > 100) {
      return t('salaryLine.error.percent', { name });
    }
    const key = name.toLowerCase();
    if (seen.has(key)) return t('salaryLine.error.duplicate', { name });
    seen.add(key);
  }

  return null;
}

/** The resolved lines of a salary view, ready for the editor. */
export function editableComponents(
  components: readonly ResolvedSalaryComponent[] | undefined,
): SalaryComponent[] {
  return toStoredComponents(components);
}
