import { describe, expect, it } from 'vitest';
import { createDisplay } from '@/lib/i18n/display';
import {
  componentAmount,
  componentDetail,
  componentName,
  componentProblem,
  legacyComponents,
  salaryTotals,
  toStoredComponents,
} from '@/lib/salary';
import type { ResolvedSalaryComponent, SalaryComponent } from '@/types';

const fixed = (
  name: string,
  kind: SalaryComponent['kind'],
  value: number,
): SalaryComponent => ({ name, kind, basis: 'FIXED', value });

const percent = (
  name: string,
  kind: SalaryComponent['kind'],
  value: number,
): SalaryComponent => ({ name, kind, basis: 'PERCENT_OF_BASIC', value });

describe('salary lines', () => {
  it('takes a fixed line as the amount it is', () => {
    expect(componentAmount(fixed('Loan', 'DEDUCTION', 750), 6000)).toBe(750);
  });

  it('prices a share of the basic salary to the cent', () => {
    expect(componentAmount(percent('Social insurance', 'DEDUCTION', 11), 6000)).toBe(660);
    expect(componentAmount(percent('Income tax', 'DEDUCTION', 7.5), 5233.33)).toBe(392.5);
  });

  it('says how a line was worked out', () => {
    expect(componentDetail(percent('Social insurance', 'DEDUCTION', 11))).toBe('11% of basic');
    expect(componentDetail(fixed('Loan', 'DEDUCTION', 750))).toBe('');
  });

  it('adds the earning lines and the deduction lines separately', () => {
    expect(
      salaryTotals(8000, [
        fixed('Housing allowance', 'EARNING', 1000),
        percent('Social insurance', 'DEDUCTION', 11),
        fixed('Loan', 'DEDUCTION', 500),
      ]),
    ).toEqual({ earnings: 1000, deductions: 1380, netSalary: 7620 });
  });

  it('is the basic salary alone when there are no lines', () => {
    expect(salaryTotals(5000, [])).toEqual({
      earnings: 0,
      deductions: 0,
      netSalary: 5000,
    });
  });

  it('reads the two figures of an older salary as the lines they stood for', () => {
    expect(legacyComponents(500, 200)).toEqual([
      fixed('Allowances', 'EARNING', 500),
      fixed('Deductions on record', 'DEDUCTION', 200),
    ]);
    expect(legacyComponents(0, 0)).toEqual([]);
  });

  it('sends only the figures the server stores', () => {
    const resolved: ResolvedSalaryComponent[] = [
      {
        name: '  Loan  ',
        kind: 'DEDUCTION',
        basis: 'FIXED',
        value: 100,
        amount: 100,
        detail: '',
      },
    ];

    expect(toStoredComponents(resolved)).toEqual([
      { name: 'Loan', kind: 'DEDUCTION', basis: 'FIXED', value: 100 },
    ]);
  });

  it('refuses a line with no name, a duplicate name or a share above 100%', () => {
    expect(componentProblem([fixed('   ', 'DEDUCTION', 10)])).toMatch(/needs a name/);
    expect(
      componentProblem([fixed('Loan', 'DEDUCTION', 10), fixed('loan', 'DEDUCTION', 20)]),
    ).toMatch(/both called/);
    expect(componentProblem([percent('Tax', 'DEDUCTION', 120)])).toMatch(/more than 100%/);
    expect(componentProblem([percent('Tax', 'DEDUCTION', 100)])).toBeNull();
    expect(componentProblem([fixed('Loan', 'DEDUCTION', -1)])).toMatch(/0 or more/);
  });
});

describe('the names the app writes itself', () => {
  it('translates the two lines the app writes itself', () => {
    const arabic = createDisplay('ar');
    expect(componentName('Allowances', arabic)).toBe('البدلات');
    expect(componentName('Deductions on record', arabic)).toBe('الخصومات');
  });

  it('leaves a name the admin typed alone', () => {
    const arabic = createDisplay('ar');
    expect(componentName('Social insurance', arabic)).toBe('Social insurance');
    expect(componentName('بدل مواصلات', arabic)).toBe('بدل مواصلات');
  });
});
