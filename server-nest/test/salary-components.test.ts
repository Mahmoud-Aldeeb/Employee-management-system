import { describe, expect, it } from 'vitest';
import { SalaryComponentBasis } from '../src/common/enums/salary-component-basis.enum.js';
import { SalaryComponentKind } from '../src/common/enums/salary-component-kind.enum.js';
import {
  componentAmount,
  componentProblem,
  componentTotals,
  componentsFromTotals,
  describeComponent,
  normalizeComponents,
  resolveComponents,
  type SalaryComponent,
} from '../src/salaries/salary-components.js';

const fixed = (
  name: string,
  kind: SalaryComponentKind,
  value: number,
): SalaryComponent => ({ name, kind, basis: SalaryComponentBasis.FIXED, value });

const percent = (
  name: string,
  kind: SalaryComponentKind,
  value: number,
): SalaryComponent => ({
  name,
  kind,
  basis: SalaryComponentBasis.PERCENT_OF_BASIC,
  value,
});

describe('salary components', () => {
  it('takes a fixed component as the amount it is', () => {
    expect(componentAmount(fixed('Loan', SalaryComponentKind.DEDUCTION, 750), 6000)).toBe(750);
  });

  it('prices a percentage of the basic salary to the cent', () => {
    expect(
      componentAmount(percent('Social insurance', SalaryComponentKind.DEDUCTION, 11), 6000),
    ).toBe(660);
    expect(
      componentAmount(percent('Income tax', SalaryComponentKind.DEDUCTION, 7.5), 5233.33),
    ).toBe(392.5);
  });

  it('charges nothing for a component with no value', () => {
    expect(componentAmount(fixed('Loan', SalaryComponentKind.DEDUCTION, 0), 6000)).toBe(0);
    expect(
      componentAmount(percent('Social insurance', SalaryComponentKind.DEDUCTION, 0), 6000),
    ).toBe(0);
  });

  it('resolves every line and says how each amount was worked out', () => {
    const resolved = resolveComponents(8000, [
      fixed('Housing allowance', SalaryComponentKind.EARNING, 1000),
      percent('Social insurance', SalaryComponentKind.DEDUCTION, 11),
    ]);

    expect(resolved).toEqual([
      {
        name: 'Housing allowance',
        kind: SalaryComponentKind.EARNING,
        basis: SalaryComponentBasis.FIXED,
        value: 1000,
        amount: 1000,
        detail: '',
      },
      {
        name: 'Social insurance',
        kind: SalaryComponentKind.DEDUCTION,
        basis: SalaryComponentBasis.PERCENT_OF_BASIC,
        value: 11,
        amount: 880,
        detail: '11% of basic',
      },
    ]);
  });

  it('adds the earning lines and the deduction lines separately', () => {
    const resolved = resolveComponents(8000, [
      fixed('Housing allowance', SalaryComponentKind.EARNING, 1000),
      fixed('Transport allowance', SalaryComponentKind.EARNING, 250.5),
      percent('Social insurance', SalaryComponentKind.DEDUCTION, 11),
      fixed('Loan', SalaryComponentKind.DEDUCTION, 500),
    ]);

    expect(componentTotals(resolved)).toEqual({ earnings: 1250.5, deductions: 1380 });
  });

  it('reads the two figures of an old salary as the lines they stood for', () => {
    const components = componentsFromTotals(500, 200);

    expect(components).toEqual([
      fixed('Allowances', SalaryComponentKind.EARNING, 500),
      fixed('Deductions on record', SalaryComponentKind.DEDUCTION, 200),
    ]);
    // The net pay of a salary written before the change is unchanged.
    expect(componentTotals(resolveComponents(5000, components))).toEqual({
      earnings: 500,
      deductions: 200,
    });
  });

  it('leaves out the line an old salary never had', () => {
    expect(componentsFromTotals(0, 200).map((component) => component.name)).toEqual([
      'Deductions on record',
    ]);
    expect(componentsFromTotals(0, 0)).toEqual([]);
  });

  it('trims a name and keeps the number it was given', () => {
    expect(
      normalizeComponents([
        { ...fixed('  Social insurance  ', SalaryComponentKind.DEDUCTION, 300.005) },
      ]),
    ).toEqual([fixed('Social insurance', SalaryComponentKind.DEDUCTION, 300.01)]);
  });

  it('refuses a line with no name', () => {
    expect(componentProblem([fixed('   ', SalaryComponentKind.DEDUCTION, 100)])).toMatch(
      /needs a name/,
    );
  });

  it('refuses two lines with the same name', () => {
    expect(
      componentProblem([
        fixed('Loan', SalaryComponentKind.DEDUCTION, 100),
        fixed('loan', SalaryComponentKind.DEDUCTION, 200),
      ]),
    ).toMatch(/both called "loan"/);
  });

  it('refuses a percentage above a hundred', () => {
    expect(
      componentProblem([percent('Tax', SalaryComponentKind.DEDUCTION, 120)]),
    ).toMatch(/more than 100%/);
    expect(
      componentProblem([percent('Tax', SalaryComponentKind.DEDUCTION, 100)]),
    ).toBeNull();
  });

  it('refuses an amount below zero', () => {
    expect(componentProblem([fixed('Loan', SalaryComponentKind.DEDUCTION, -5)])).toMatch(
      /0 or more/,
    );
  });

  it('says what a line is, for the audit log', () => {
    expect(describeComponent(fixed('Loan', SalaryComponentKind.DEDUCTION, 750))).toBe(
      'Loan -750',
    );
    expect(
      describeComponent(percent('Social insurance', SalaryComponentKind.DEDUCTION, 11)),
    ).toBe('Social insurance -11%');
    expect(
      describeComponent(fixed('Housing allowance', SalaryComponentKind.EARNING, 1000)),
    ).toBe('Housing allowance +1000');
  });
});
