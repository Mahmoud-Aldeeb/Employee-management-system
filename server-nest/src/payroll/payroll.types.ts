import type { PayslipLine } from './payroll-rules.js';

/** Where a line of a payroll preview stands. */
export type PayrollLineStatus = 'ready' | 'issued' | 'skipped';

/** One employee's row in a payroll preview or export. */
export interface PayrollLine {
  employeeId: string;
  staffNumber: string;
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
  /** What the basic comes to for the days of the month they are paid for. */
  paidBasicSalary: number;
  /** The days paid, and the days the month is counted as. */
  paidDays: number;
  basisDays: number;
  /** True when the month is a partial one. */
  prorated: boolean;
  /** What the salary's earning components come to. */
  earnings: number;
  /** The same figure under the name the payslip has always carried. */
  allowances: number;
  salaryDeductions: number;
  absentDays: number;
  lateDays: number;
  lateMinutes: number;
  absenceDeduction: number;
  latenessDeduction: number;
  deductions: number;
  netSalary: number;
  /** The salary's named earning lines, with their amounts. */
  earningLines: PayslipLine[];
  deductionLines: PayslipLine[];
}

export interface PayrollTotals {
  employees: number;
  ready: number;
  issued: number;
  skipped: number;
  deductions: number;
  netSalary: number;
}
