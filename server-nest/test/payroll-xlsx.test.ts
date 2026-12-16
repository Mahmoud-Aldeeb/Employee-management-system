import { describe, expect, it } from 'vitest';
import type { PayrollLine } from '../src/payroll/payroll.types.js';
import { buildPayrollSheet, payrollFileName } from '../src/payroll/payroll-sheet.js';
import { columnName, crc32 } from '../src/payroll/xlsx.js';
import { readZipEntries } from './utils/zip.js';

const line = (overrides: Partial<PayrollLine> = {}): PayrollLine => ({
  employeeId: 'e1',
  firstName: 'Sara',
  lastName: 'Ali',
  position: 'Accountant',
  department: 'Finance',
  status: 'ready',
  skipReason: null,
  payslipId: null,
  basicSalary: 6000,
  allowances: 600,
  salaryDeductions: 300,
  absentDays: 2,
  lateDays: 3,
  lateMinutes: 135,
  absenceDeduction: 400,
  latenessDeduction: 300,
  deductions: 1000,
  netSalary: 5600,
  deductionLines: [
    { label: 'Absence', detail: '2 days × 1 day pay', amount: 400 },
  ],
  ...overrides,
});

const sheet = (lines: PayrollLine[] = [line(), line({ employeeId: 'e2', firstName: 'Omar', lastName: 'Hassan', status: 'issued', payslipId: 'p1' })]) =>
  buildPayrollSheet({
    period: { month: 11, year: 2026 },
    companyName: 'Northwind Trading',
    currency: 'EGP',
    lines,
    totals: {
      employees: lines.length,
      ready: 1,
      issued: 1,
      skipped: 0,
      deductions: 1000,
      netSalary: 5600,
    },
  });

describe('payroll spreadsheet', () => {
  it('writes the parts a spreadsheet reader expects', () => {
    const entries = readZipEntries(sheet());

    expect([...entries.keys()].sort()).toEqual([
      '[Content_Types].xml',
      '_rels/.rels',
      'xl/_rels/workbook.xml.rels',
      'xl/styles.xml',
      'xl/workbook.xml',
      'xl/worksheets/sheet1.xml',
    ]);
    expect(entries.get('xl/workbook.xml')!.toString()).toContain(
      'name="Payroll 11-2026"',
    );
  });

  it('puts one row per employee and a total row in the sheet', () => {
    const xml = readZipEntries(sheet())
      .get('xl/worksheets/sheet1.xml')!
      .toString();

    expect(xml).toContain('Northwind Trading');
    expect(xml).toContain('Payroll for November 2026');
    expect(xml).toContain('Net pay');
    expect(xml).toContain('Sara Ali');
    expect(xml).toContain('Omar Hassan');
    expect(xml).toContain('Already issued');
    expect(xml).toContain('Absence: 2 days × 1 day pay (EGP 400.00)');
    // The total row adds both basic salaries: 6000 + 6000.
    expect(xml).toContain('<c r="E6" s="3"><v>12000</v></c>');
    expect(xml).toContain('>Total<');
  });

  it('escapes what XML refuses and what a name can carry', () => {
    const xml = readZipEntries(
      sheet([line({ firstName: 'Sara & <Ali>', lastName: 'Test' })]),
    )
      .get('xl/worksheets/sheet1.xml')!
      .toString();

    expect(xml).toContain('Sara &amp; &lt;Ali&gt; Test');
  });

  it('names the download after the month', () => {
    expect(payrollFileName({ month: 11, year: 2026 })).toBe('payroll-2026-11.xlsx');
  });

  it('names columns the way a spreadsheet does', () => {
    expect(columnName(0)).toBe('A');
    expect(columnName(25)).toBe('Z');
    expect(columnName(26)).toBe('AA');
    expect(columnName(27)).toBe('AB');
  });

  it('checksums the same bytes the same way', () => {
    expect(crc32(Buffer.from('123456789'))).toBe(0xcbf43926);
  });
});
