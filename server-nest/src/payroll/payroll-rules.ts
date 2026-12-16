import type { CompanySettingsValues } from '../company-settings/company-settings.defaults.js';
import { lateAfterMinutes, timeToMinutes } from '../company-settings/company-settings.rules.js';
import { AttendanceStatus } from '../common/enums/attendance-status.enum.js';
import { EmploymentStatus } from '../common/enums/employment-status.enum.js';
import { LatenessPolicy } from '../common/enums/lateness-policy.enum.js';
import { cairoMinutesOfDay } from '../common/utils/cairo-time.js';

/** A month of payroll, 1 = January. */
export interface MonthPeriod {
  month: number;
  year: number;
}

/** The company settings a payroll run reads, flattened for the arithmetic. */
export interface PayrollRules {
  absencePayDays: number;
  /** The ISO 4217 code every amount is written in. */
  currency: string;
  latenessPolicy: LatenessPolicy;
  latenessPayDays: number;
  payrollDaysPerMonth: number;
  /** Minutes in a working day, for charging lateness pro rata. */
  workdayMinutes: number;
  /** The Cairo minute of the day after which a check-in is late. */
  lateAfterMinutes: number;
}

export interface AttendanceRow {
  status: AttendanceStatus;
  checkIn: Date | null;
}

export interface AttendanceTally {
  absentDays: number;
  lateDays: number;
  lateMinutes: number;
}

/** One reason on a payslip, with the amount it took off. */
export interface DeductionLine {
  label: string;
  detail: string;
  amount: number;
}

export interface PayInput {
  basicSalary: number;
  allowances: number;
  salaryDeductions: number;
  tally: AttendanceTally;
}

export interface PayCalculation {
  basicSalary: number;
  allowances: number;
  salaryDeductions: number;
  absenceDeduction: number;
  latenessDeduction: number;
  /** Every deduction, the salary record's included. */
  deductions: number;
  netSalary: number;
  dailyRate: number;
  deductionLines: DeductionLine[];
}

/** Employees a run leaves alone, and why. */
export const PAYROLL_SKIP_REASONS = {
  deactivated: 'Deactivated',
  inactive: 'Not active',
  beforeJoining: 'Joined after this month',
} as const;

export type PayrollSkipReason =
  (typeof PAYROLL_SKIP_REASONS)[keyof typeof PAYROLL_SKIP_REASONS];

/** `YYYY-MM-DD` keys of the first and last day of the month. */
export function monthDays(period: MonthPeriod) {
  const start = new Date(Date.UTC(period.year, period.month - 1, 1));
  const end = new Date(Date.UTC(period.year, period.month, 0));
  return { start, end };
}

/** The half-open range a month's attendance rows fall in. */
export function monthRange(period: MonthPeriod) {
  return {
    start: new Date(Date.UTC(period.year, period.month - 1, 1)),
    end: new Date(Date.UTC(period.year, period.month, 1)),
  };
}

/** `11/2026`, the period the app already prints on a payslip. */
export function periodLabel(period: MonthPeriod) {
  return `${String(period.month).padStart(2, '0')}/${period.year}`;
}

/** `November 2026`. */
export function periodName(period: MonthPeriod) {
  return new Intl.DateTimeFormat('en-GB', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(period.year, period.month - 1, 1)));
}

export function roundMoney(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Money as the app writes it: the settings' currency, two decimals, grouped.
 * The web app keeps the same formatter in `web/lib/format.ts`, so a payslip on
 * screen and the PDF read the same.
 */
export function formatMoney(value: number, currency: string) {
  const amount = Math.abs(roundMoney(value)).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${value < 0 ? '-' : ''}${currency} ${amount}`;
}

export function rulesFromSettings(settings: CompanySettingsValues): PayrollRules {
  const start = timeToMinutes(settings.workdayStart);
  const end = timeToMinutes(settings.workdayEnd);

  return {
    absencePayDays: settings.absencePayDays,
    currency: settings.currency,
    latenessPolicy: settings.latenessPolicy,
    latenessPayDays: settings.latenessPayDays,
    payrollDaysPerMonth: settings.payrollDaysPerMonth,
    workdayMinutes: Math.max(0, end - start),
    lateAfterMinutes: lateAfterMinutes(settings),
  };
}

/** What the month's attendance rows cost, before any money is involved. */
export function tallyAttendance(
  rows: readonly AttendanceRow[],
  rules: PayrollRules,
): AttendanceTally {
  let absentDays = 0;
  let lateDays = 0;
  let lateMinutes = 0;

  for (const row of rows) {
    if (row.status === AttendanceStatus.ABSENT) {
      absentDays += 1;
      continue;
    }
    if (row.status !== AttendanceStatus.LATE) continue;

    lateDays += 1;
    if (row.checkIn) {
      lateMinutes += Math.max(
        0,
        cairoMinutesOfDay(row.checkIn) - rules.lateAfterMinutes,
      );
    }
  }

  return { absentDays, lateDays, lateMinutes };
}

export function dailyRateOf(basicSalary: number, rules: PayrollRules) {
  if (rules.payrollDaysPerMonth <= 0) return 0;
  return basicSalary / rules.payrollDaysPerMonth;
}

function latenessCharge(
  tally: AttendanceTally,
  rules: PayrollRules,
  dailyRate: number,
) {
  if (rules.latenessPolicy === LatenessPolicy.PER_LATE_DAY) {
    return roundMoney(tally.lateDays * rules.latenessPayDays * dailyRate);
  }
  if (rules.latenessPolicy === LatenessPolicy.PRORATED) {
    if (rules.workdayMinutes <= 0) return 0;
    return roundMoney((dailyRate * tally.lateMinutes) / rules.workdayMinutes);
  }
  return 0;
}

function daysLabel(days: number) {
  return `${days} ${days === 1 ? 'day' : 'days'}`;
}

/** The reasons behind the deductions, in the order a payslip lists them. */
function linesOf(
  input: PayInput,
  rules: PayrollRules,
  dailyRate: number,
  absenceDeduction: number,
  latenessDeduction: number,
): DeductionLine[] {
  const lines: DeductionLine[] = [];

  if (input.salaryDeductions > 0) {
    lines.push({
      label: 'Deductions on record',
      detail: 'Recorded on the salary',
      amount: roundMoney(input.salaryDeductions),
    });
  }

  if (absenceDeduction > 0) {
    lines.push({
      label: 'Absence',
      detail: `${daysLabel(input.tally.absentDays)} × ${rules.absencePayDays} day pay at ${formatMoney(dailyRate, rules.currency)} a day`,
      amount: absenceDeduction,
    });
  }

  if (latenessDeduction > 0) {
    const detail =
      rules.latenessPolicy === LatenessPolicy.PER_LATE_DAY
        ? `${daysLabel(input.tally.lateDays)} late × ${rules.latenessPayDays} day pay`
        : `${input.tally.lateMinutes} minutes late of a ${rules.workdayMinutes}-minute day`;
    lines.push({ label: 'Lateness', detail, amount: latenessDeduction });
  }

  return lines;
}

/**
 * What one employee is paid for the month. With the shipped settings nothing
 * is charged for absence or lateness, so this is the basic salary plus the
 * allowances minus the deductions already on the salary record.
 */
export function calculatePay(
  input: PayInput,
  rules: PayrollRules,
): PayCalculation {
  const basicSalary = roundMoney(input.basicSalary);
  const allowances = roundMoney(input.allowances);
  const salaryDeductions = roundMoney(input.salaryDeductions);
  const dailyRate = dailyRateOf(basicSalary, rules);

  const absenceDeduction = roundMoney(
    input.tally.absentDays * rules.absencePayDays * dailyRate,
  );
  const latenessDeduction = latenessCharge(input.tally, rules, dailyRate);
  const deductions = roundMoney(
    salaryDeductions + absenceDeduction + latenessDeduction,
  );

  return {
    basicSalary,
    allowances,
    salaryDeductions,
    absenceDeduction,
    latenessDeduction,
    deductions,
    netSalary: roundMoney(basicSalary + allowances - deductions),
    dailyRate,
    deductionLines: linesOf(
      input,
      rules,
      dailyRate,
      absenceDeduction,
      latenessDeduction,
    ),
  };
}

/** Why a run leaves an employee alone, or null when they are paid. */
export function skipReasonFor(
  employee: {
    isDeleted?: boolean | null;
    employmentStatus: EmploymentStatus;
    joinDate: Date;
  },
  period: MonthPeriod,
): PayrollSkipReason | null {
  if (employee.isDeleted) return PAYROLL_SKIP_REASONS.deactivated;
  if (employee.employmentStatus !== EmploymentStatus.ACTIVE) {
    return PAYROLL_SKIP_REASONS.inactive;
  }

  const { end } = monthDays(period);
  if (new Date(employee.joinDate).getTime() > end.getTime()) {
    return PAYROLL_SKIP_REASONS.beforeJoining;
  }

  return null;
}

/** The days a month has, for the preview's "of 30" wording. */
export function daysInMonth(period: MonthPeriod) {
  return new Date(Date.UTC(period.year, period.month, 0)).getUTCDate();
}
