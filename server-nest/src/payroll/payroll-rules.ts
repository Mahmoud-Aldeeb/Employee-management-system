import type { CompanySettingsValues } from '../company-settings/company-settings.defaults.js';
import { lateAfterMinutes, timeToMinutes } from '../company-settings/company-settings.rules.js';
import { AttendanceStatus } from '../common/enums/attendance-status.enum.js';
import { EmploymentStatus } from '../common/enums/employment-status.enum.js';
import { LatenessPolicy } from '../common/enums/lateness-policy.enum.js';
import { PayrollMonthBasis } from '../common/enums/payroll-month-basis.enum.js';
import {
  isHolidayDay,
  type HolidayCalendar,
} from '../holidays/holidays.rules.js';
import { cairoMinutesOfDay } from '../common/utils/cairo-time.js';
import { SalaryComponentKind } from '../common/enums/salary-component-kind.enum.js';
import {
  componentTotals,
  resolveComponents,
  roundMoney,
  type ResolvedSalaryComponent,
  type SalaryComponent,
} from '../salaries/salary-components.js';

export { roundMoney };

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
  /** The days the month's salary is divided by, after the basis is applied. */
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

/** One line of a payslip: what it is for, the working, and the money. */
export interface PayslipLine {
  label: string;
  detail: string;
  amount: number;
}

/** The same line, under the name it had when only deductions had lines. */
export type DeductionLine = PayslipLine;

export interface PayInput {
  basicSalary: number;
  /** The salary's named lines; their amounts are worked out here. */
  components: readonly SalaryComponent[];
  tally: AttendanceTally;
  /** The days of the month this employee is paid for; omitted means all of them. */
  paidDays?: number;
}

export interface PayCalculation {
  basicSalary: number;
  /** What the basic comes to for the days of the month they are paid for. */
  paidBasicSalary: number;
  /** The days paid, and the days the month is counted as. */
  paidDays: number;
  basisDays: number;
  /** True when the month is a partial one, so the payslip says why. */
  prorated: boolean;
  /** What the earning components come to. */
  earnings: number;
  /** The same figure under the name the payslip has always carried. */
  allowances: number;
  /** What the deduction components come to, before absence and lateness. */
  salaryDeductions: number;
  absenceDeduction: number;
  latenessDeduction: number;
  /** Every deduction, the salary's own lines included. */
  deductions: number;
  netSalary: number;
  dailyRate: number;
  earningLines: PayslipLine[];
  deductionLines: PayslipLine[];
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

const DAY_MS = 86_400_000;

/** The month a run covers, and the days the company does not work in it. */
export interface PayrollMonth {
  period: MonthPeriod;
  holidays: HolidayCalendar;
}

/** The days nobody works in the month: neither a weekend nor a holiday. */
export function workingDaysInMonth(
  period: MonthPeriod,
  weekendDays: readonly number[],
  holidays: HolidayCalendar,
) {
  const { start, end } = monthDays(period);
  let days = 0;

  for (let time = start.getTime(); time <= end.getTime(); time += DAY_MS) {
    const day = new Date(time);
    if (weekendDays.includes(day.getUTCDay())) continue;
    if (isHolidayDay(holidays, day)) continue;
    days += 1;
  }

  return days;
}

/** The divisor the company's basis gives a month. */
export function payrollDaysFor(
  settings: CompanySettingsValues,
  month: PayrollMonth,
) {
  if (settings.payrollMonthBasis !== PayrollMonthBasis.WORKING_DAYS) {
    return settings.payrollDaysPerMonth;
  }
  return workingDaysInMonth(
    month.period,
    settings.weekendDays,
    month.holidays,
  );
}

/** A day the company works in the month, for the working-days basis. */
function isWorkday(
  day: Date,
  weekendDays: readonly number[],
  holidays: HolidayCalendar,
) {
  return (
    !weekendDays.includes(day.getUTCDay()) && !isHolidayDay(holidays, day)
  );
}

/**
 * The days of the month an employee is paid for. Someone who joined before it
 * started is paid for the whole month; someone who joined during it is paid
 * from the day they joined, counted the way the company counts a month.
 */
export function paidDaysIn(
  period: MonthPeriod,
  joinDate: Date,
  settings: CompanySettingsValues,
  month: PayrollMonth,
) {
  const { start, end } = monthDays(period);
  const joined = new Date(
    Date.UTC(
      joinDate.getUTCFullYear(),
      joinDate.getUTCMonth(),
      joinDate.getUTCDate(),
    ),
  );
  if (joined.getTime() <= start.getTime()) {
    return payrollDaysFor(settings, month);
  }

  const byWorkingDays =
    settings.payrollMonthBasis === PayrollMonthBasis.WORKING_DAYS;
  let days = 0;
  for (let time = joined.getTime(); time <= end.getTime(); time += DAY_MS) {
    const day = new Date(time);
    if (byWorkingDays && !isWorkday(day, settings.weekendDays, month.holidays)) {
      continue;
    }
    days += 1;
  }

  return days;
}

export function rulesFromSettings(
  settings: CompanySettingsValues,
  month: PayrollMonth,
): PayrollRules {
  const start = timeToMinutes(settings.workdayStart);
  const end = timeToMinutes(settings.workdayEnd);

  return {
    absencePayDays: settings.absencePayDays,
    currency: settings.currency,
    latenessPolicy: settings.latenessPolicy,
    latenessPayDays: settings.latenessPayDays,
    payrollDaysPerMonth: payrollDaysFor(settings, month),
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

/** The salary's own deduction lines, in the order the salary lists them. */
function salaryDeductionLines(
  components: readonly SalaryComponent[],
  basicSalary: number,
): PayslipLine[] {
  return resolveComponents(basicSalary, components)
    .filter((component) => component.kind === SalaryComponentKind.DEDUCTION)
    .map((component) => ({
      label: component.name,
      detail: component.detail,
      amount: component.amount,
    }));
}

/** The salary's earning lines, in the order the salary lists them. */
function earningLinesOf(
  components: readonly ResolvedSalaryComponent[],
): PayslipLine[] {
  return components
    .filter((component) => component.kind === SalaryComponentKind.EARNING)
    .map((component) => ({
      label: component.name,
      detail: component.detail,
      amount: component.amount,
    }));
}

/** The reasons behind the deductions, in the order a payslip lists them. */
function linesOf(
  input: PayInput,
  rules: PayrollRules,
  dailyRate: number,
  salaryDeductions: number,
  absenceDeduction: number,
  latenessDeduction: number,
): PayslipLine[] {
  const lines: PayslipLine[] = salaryDeductionLines(
    input.components,
    input.basicSalary,
  );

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
  const dailyRate = dailyRateOf(basicSalary, rules);

  const basisDays = rules.payrollDaysPerMonth;
  const paidDays = input.paidDays ?? basisDays;
  const prorated = paidDays < basisDays;
  const paidBasicSalary = prorated
    ? roundMoney((basicSalary * paidDays) / basisDays)
    : basicSalary;

  // A partial month pays the same share of the earning lines as of the basic,
  // so one set of paid days drives the whole payslip.
  const components = resolveComponents(basicSalary, input.components);
  const paidComponents = prorated
    ? components.map((component) =>
        component.kind === SalaryComponentKind.EARNING
          ? {
              ...component,
              amount: roundMoney((component.amount * paidDays) / basisDays),
            }
          : component,
      )
    : components;
  const totals = componentTotals(paidComponents);
  const absenceDeduction = roundMoney(
    input.tally.absentDays * rules.absencePayDays * dailyRate,
  );
  const latenessDeduction = latenessCharge(input.tally, rules, dailyRate);
  const deductions = roundMoney(
    totals.deductions + absenceDeduction + latenessDeduction,
  );

  return {
    basicSalary,
    paidBasicSalary,
    paidDays,
    basisDays,
    prorated,
    earnings: totals.earnings,
    allowances: totals.earnings,
    salaryDeductions: totals.deductions,
    absenceDeduction,
    latenessDeduction,
    deductions,
    netSalary: roundMoney(paidBasicSalary + totals.earnings - deductions),
    dailyRate,
    earningLines: earningLinesOf(paidComponents),
    deductionLines: linesOf(
      input,
      rules,
      dailyRate,
      totals.deductions,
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
