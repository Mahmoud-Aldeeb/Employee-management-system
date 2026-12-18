import { formatMoney, periodName, type MonthPeriod } from './payroll-rules.js';
import type { PayrollLine, PayrollTotals } from './payroll.types.js';
import { buildXlsx, type XlsxRow } from './xlsx.js';

/** What the admin reviews before approving a month. */
export interface PayrollSheetInput {
  period: MonthPeriod;
  companyName: string;
  /** The ISO 4217 code the reasons are written in. */
  currency: string;
  lines: PayrollLine[];
  totals: PayrollTotals;
}

const HEADERS = [
  'Staff number',
  'Employee',
  'Department',
  'Position',
  'Status',
  'Basic salary',
  'Allowances',
  'Absence days',
  'Late days',
  'Late minutes',
  'Absence deduction',
  'Lateness deduction',
  'Other deductions',
  'Total deductions',
  'Net pay',
  'Deduction reasons',
];

const WIDTHS = [16, 24, 18, 20, 18, 14, 12, 12, 10, 12, 17, 17, 16, 16, 14, 60];

/** `Payroll 11-2026`, the one sheet of a month's export. */
export function payrollSheetName(period: MonthPeriod) {
  return `Payroll ${String(period.month).padStart(2, '0')}-${period.year}`;
}

export function payrollFileName(period: MonthPeriod) {
  return `payroll-${period.year}-${String(period.month).padStart(2, '0')}.xlsx`;
}

function statusText(line: PayrollLine) {
  if (line.status === 'issued') return 'Already issued';
  if (line.status === 'skipped') return `Skipped: ${line.skipReason ?? 'not eligible'}`;
  return 'Ready';
}

function reasonsOf(line: PayrollLine, currency: string) {
  return line.deductionLines
    .map(
      (reason) =>
        `${reason.label}: ${reason.detail} (${formatMoney(reason.amount, currency)})`,
    )
    .join('; ');
}

function lineRow(line: PayrollLine, currency: string): XlsxRow {
  return {
    cells: [
      { value: line.staffNumber },
      { value: `${line.firstName} ${line.lastName}` },
      { value: line.department ?? '' },
      { value: line.position },
      { value: statusText(line) },
      { value: line.basicSalary, money: true },
      { value: line.allowances, money: true },
      { value: line.absentDays },
      { value: line.lateDays },
      { value: line.lateMinutes },
      { value: line.absenceDeduction, money: true },
      { value: line.latenessDeduction, money: true },
      { value: line.salaryDeductions, money: true },
      { value: line.deductions, money: true },
      { value: line.netSalary, money: true },
      { value: reasonsOf(line, currency) },
    ],
  };
}

function totalRow(input: PayrollSheetInput): XlsxRow {
  const sum = (pick: (line: PayrollLine) => number) =>
    Math.round(input.lines.reduce((total, line) => total + pick(line), 0) * 100) /
    100;

  return {
    bold: true,
    cells: [
      { value: 'Total' },
      { value: null },
      { value: null },
      { value: null },
      { value: sum((line) => line.basicSalary), money: true },
      { value: sum((line) => line.allowances), money: true },
      { value: sum((line) => line.absentDays) },
      { value: sum((line) => line.lateDays) },
      { value: sum((line) => line.lateMinutes) },
      { value: sum((line) => line.absenceDeduction), money: true },
      { value: sum((line) => line.latenessDeduction), money: true },
      { value: sum((line) => line.salaryDeductions), money: true },
      { value: sum((line) => line.deductions), money: true },
      { value: sum((line) => line.netSalary), money: true },
      { value: null },
    ],
  };
}

/** The month as one sheet: a row per employee and a total row. */
export function buildPayrollSheet(input: PayrollSheetInput) {
  const rows: XlsxRow[] = [
    { bold: true, cells: [{ value: input.companyName }] },
    {
      bold: true,
      cells: [{ value: `Payroll for ${periodName(input.period)}` }],
    },
    {
      bold: true,
      cells: HEADERS.map((header) => ({ value: header })),
    },
    ...input.lines.map((line) => lineRow(line, input.currency)),
    totalRow(input),
  ];

  return buildXlsx({
    name: payrollSheetName(input.period),
    rows,
    widths: WIDTHS,
  });
}
