import { buildXlsx, type XlsxRow } from '../payroll/xlsx.js';

/** One payslip of the list, as the spreadsheet writes it. */
export interface PayslipSheetRow {
  staffNumber: string;
  employee: { firstName: string; lastName: string } | null;
  month: number;
  year: number;
  basicSalary: number;
  allowances: number;
  deductions: number;
  netSalary: number;
}

/** The same columns the CSV export has, in the same order. */
const HEADERS = [
  'Staff Number',
  'Employee First Name',
  'Employee Last Name',
  'Month',
  'Year',
  'Basic Salary',
  'Allowances',
  'Deductions',
  'Net Salary',
];

const WIDTHS = [16, 22, 22, 10, 10, 14, 12, 12, 14];

const SHEET_NAME = 'Payslips';

/** `payslips-2026-12-14.xlsx`: the day the list was exported. */
export function payslipsFileName(today: Date = new Date()) {
  return `payslips-${today.toISOString().slice(0, 10)}.xlsx`;
}

function rowOf(payslip: PayslipSheetRow): XlsxRow {
  return {
    cells: [
      { value: payslip.staffNumber },
      { value: payslip.employee?.firstName ?? '' },
      { value: payslip.employee?.lastName ?? '' },
      { value: payslip.month },
      { value: payslip.year },
      { value: payslip.basicSalary, money: true },
      { value: payslip.allowances, money: true },
      { value: payslip.deductions, money: true },
      { value: payslip.netSalary, money: true },
    ],
  };
}

/** The payslip list as one sheet: a header row and a row per payslip. */
export function buildPayslipsSheet(rows: PayslipSheetRow[]) {
  return buildXlsx({
    name: SHEET_NAME,
    rows: [
      { bold: true, cells: HEADERS.map((header) => ({ value: header })) },
      ...rows.map(rowOf),
    ],
    widths: WIDTHS,
  });
}
