import type { DeductionLine } from './payroll-rules.js';

/** Where a line of a payroll preview stands. */
export type PayrollLineStatus = 'ready' | 'issued' | 'skipped';

/** One employee's row in a payroll preview or export. */
export interface PayrollLine {
  employeeId: string;
  firstName: string;
  lastName: string;
  position: string;
  department: string | null;
  status: PayrollLineStatus;
  /** Why a skipped line was left out, in words. */
  skipReason: string | null;
  /** The payslip that already covers the month, when there is one. */
  payslipId: string | null;
  basicSalary: number;
  allowances: number;
  salaryDeductions: number;
  absentDays: number;
  lateDays: number;
  lateMinutes: number;
  absenceDeduction: number;
  latenessDeduction: number;
  deductions: number;
  netSalary: number;
  deductionLines: DeductionLine[];
}

export interface PayrollTotals {
  employees: number;
  ready: number;
  issued: number;
  skipped: number;
  deductions: number;
  netSalary: number;
}
