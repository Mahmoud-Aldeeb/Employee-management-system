import type { AuditChange } from '../audit/audit.types.js';
import { LATENESS_POLICIES } from '../common/enums/lateness-policy.enum.js';
import { PAYROLL_MONTH_BASES } from '../common/enums/payroll-month-basis.enum.js';
import {
  DEFAULT_COMPANY_SETTINGS,
  SETTINGS_FIELDS,
  type CompanySettingsValues,
} from './company-settings.defaults.js';

export const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
export const CURRENCY_PATTERN = /^[A-Za-z]{3}$/;
export const MAX_COMPANY_NAME_LENGTH = 120;
export const MAX_DEPARTMENT_LENGTH = 60;
export const MAX_LATE_GRACE_MINUTES = 120;
export const MAX_PAY_DAYS = 31;
export const MAX_PAYROLL_DAYS_PER_MONTH = 31;
export const MAX_LEAVE_DAYS = 60;
export const MAX_SENIOR_YEARS = 50;
export const MAX_LEAVE_WAITING_MONTHS = 24;

export const DAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

export type WorkdayRules = Pick<
  CompanySettingsValues,
  'workdayStart' | 'lateGraceMinutes' | 'weekendDays'
>;

export function timeToMinutes(time: string) {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

/** The minute of the day after which a check-in counts as late. */
export function lateAfterMinutes(settings: WorkdayRules) {
  return timeToMinutes(settings.workdayStart) + settings.lateGraceMinutes;
}

export function isWeekendDay(
  settings: Pick<CompanySettingsValues, 'weekendDays'>,
  day: number,
) {
  return settings.weekendDays.includes(day);
}

/** The configured spelling of a department, or null when it is unknown. */
export function findDepartment(
  departments: readonly string[],
  name: string,
): string | null {
  const wanted = tidy(name).toLowerCase();

  return (
    departments.find((department) => department.toLowerCase() === wanted) ??
    null
  );
}

export function tidy(value: string) {
  return value.trim().replace(/\s+/g, ' ');
}

/** Money-adjacent day counts are kept to two decimals. */
export function roundDays(value: number) {
  return Math.round(value * 100) / 100;
}

function isPayDays(value: number) {
  return (
    Number.isFinite(value) &&
    value >= 0 &&
    value <= MAX_PAY_DAYS &&
    roundDays(value) === value
  );
}

function isLeaveDays(value: number) {
  return Number.isInteger(value) && value >= 0 && value <= MAX_LEAVE_DAYS;
}

/** Trims what the admin typed. Call it only after `settingsProblem` passes. */
export function normalizeSettings(
  input: CompanySettingsValues,
): CompanySettingsValues {
  return {
    companyName: tidy(input.companyName),
    currency: tidy(input.currency).toUpperCase(),
    workdayStart: input.workdayStart.trim(),
    workdayEnd: input.workdayEnd.trim(),
    lateGraceMinutes: input.lateGraceMinutes,
    weekendDays: [...new Set(input.weekendDays)].sort((a, b) => a - b),
    departments: input.departments.map(tidy),
    absencePayDays: roundDays(input.absencePayDays),
    latenessPolicy: input.latenessPolicy,
    latenessPayDays: roundDays(input.latenessPayDays),
    payrollMonthBasis: input.payrollMonthBasis,
    payrollDaysPerMonth: input.payrollDaysPerMonth,
    leaveAnnualFirstYear: input.leaveAnnualFirstYear,
    leaveAnnualStandard: input.leaveAnnualStandard,
    leaveAnnualSenior: input.leaveAnnualSenior,
    leaveSeniorAfterYears: input.leaveSeniorAfterYears,
    leaveAnnualWaitingMonths: input.leaveAnnualWaitingMonths,
    leaveCasualPerYear: input.leaveCasualPerYear,
    leaveCasualMaxPerRequest: input.leaveCasualMaxPerRequest,
    leaveCarryOverEnabled: input.leaveCarryOverEnabled,
    leaveCarryOverMaxDays: input.leaveCarryOverMaxDays,
  };
}

/** The first thing wrong with a settings draft, or null when it is usable. */
export function settingsProblem(input: CompanySettingsValues): string | null {
  if (!tidy(input.companyName)) return 'Enter the company name';
  if (tidy(input.companyName).length > MAX_COMPANY_NAME_LENGTH) {
    return `The company name cannot be longer than ${MAX_COMPANY_NAME_LENGTH} characters`;
  }

  if (!CURRENCY_PATTERN.test(tidy(input.currency))) {
    return 'Enter the currency as a three-letter code like EGP';
  }

  if (!TIME_PATTERN.test(input.workdayStart)) {
    return 'The workday must start at a time like 09:00';
  }
  if (!TIME_PATTERN.test(input.workdayEnd)) {
    return 'The workday must end at a time like 17:00';
  }
  if (timeToMinutes(input.workdayStart) >= timeToMinutes(input.workdayEnd)) {
    return 'The workday must start before it ends';
  }

  const grace = input.lateGraceMinutes;
  if (!Number.isInteger(grace) || grace < 0 || grace > MAX_LATE_GRACE_MINUTES) {
    return `The late grace must be a whole number of minutes between 0 and ${MAX_LATE_GRACE_MINUTES}`;
  }

  if (input.weekendDays.length === 0) {
    return 'Choose at least one weekend day, or keep the whole week as working days';
  }
  if (
    input.weekendDays.some(
      (day) => !Number.isInteger(day) || day < 0 || day > 6,
    )
  ) {
    return 'Weekend days must be days of the week';
  }
  if (new Set(input.weekendDays).size !== input.weekendDays.length) {
    return 'Each weekend day can only be chosen once';
  }
  if (input.weekendDays.length > 6) {
    return 'Keep at least one working day in the week';
  }

  if (input.departments.length === 0) return 'Add at least one department';

  const seen = new Set<string>();
  for (const department of input.departments) {
    const name = tidy(department);
    if (!name) return 'A department name cannot be empty';
    if (name.length > MAX_DEPARTMENT_LENGTH) {
      return `A department name cannot be longer than ${MAX_DEPARTMENT_LENGTH} characters`;
    }
    const key = name.toLowerCase();
    if (seen.has(key)) return `The department "${name}" is listed twice`;
    seen.add(key);
  }

  if (!isPayDays(input.absencePayDays)) {
    return `The absence cost must be a number of days between 0 and ${MAX_PAY_DAYS}`;
  }
  if (!LATENESS_POLICIES.includes(input.latenessPolicy)) {
    return 'Choose how lateness is charged';
  }
  if (!isPayDays(input.latenessPayDays)) {
    return `The lateness cost must be a number of days between 0 and ${MAX_PAY_DAYS}`;
  }
  if (!PAYROLL_MONTH_BASES.includes(input.payrollMonthBasis)) {
    return 'Choose how a payroll month is counted';
  }
  if (
    !Number.isInteger(input.payrollDaysPerMonth) ||
    input.payrollDaysPerMonth < 1 ||
    input.payrollDaysPerMonth > MAX_PAYROLL_DAYS_PER_MONTH
  ) {
    return `A payroll month must be a whole number of days between 1 and ${MAX_PAYROLL_DAYS_PER_MONTH}`;
  }

  if (!isLeaveDays(input.leaveAnnualFirstYear)) {
    return `The first-year annual leave must be a whole number of days between 0 and ${MAX_LEAVE_DAYS}`;
  }
  if (!isLeaveDays(input.leaveAnnualStandard)) {
    return `The annual leave must be a whole number of days between 0 and ${MAX_LEAVE_DAYS}`;
  }
  if (!isLeaveDays(input.leaveAnnualSenior)) {
    return `The long-service annual leave must be a whole number of days between 0 and ${MAX_LEAVE_DAYS}`;
  }
  if (
    input.leaveAnnualFirstYear > input.leaveAnnualStandard ||
    input.leaveAnnualStandard > input.leaveAnnualSenior
  ) {
    return 'The annual leave cannot shrink as service grows';
  }
  if (
    !Number.isInteger(input.leaveSeniorAfterYears) ||
    input.leaveSeniorAfterYears < 1 ||
    input.leaveSeniorAfterYears > MAX_SENIOR_YEARS
  ) {
    return `The long-service threshold must be a whole number of years between 1 and ${MAX_SENIOR_YEARS}`;
  }
  if (
    !Number.isInteger(input.leaveAnnualWaitingMonths) ||
    input.leaveAnnualWaitingMonths < 0 ||
    input.leaveAnnualWaitingMonths > MAX_LEAVE_WAITING_MONTHS
  ) {
    return `The waiting period must be a whole number of months between 0 and ${MAX_LEAVE_WAITING_MONTHS}`;
  }
  if (!isLeaveDays(input.leaveCasualPerYear)) {
    return `The casual leave allowance must be a whole number of days between 0 and ${MAX_LEAVE_DAYS}`;
  }
  if (!isLeaveDays(input.leaveCasualMaxPerRequest)) {
    return `The casual leave per request must be a whole number of days between 0 and ${MAX_LEAVE_DAYS}`;
  }
  if (input.leaveCasualMaxPerRequest > input.leaveCasualPerYear) {
    return "One casual request cannot be longer than the whole year's allowance";
  }
  if (typeof input.leaveCarryOverEnabled !== 'boolean') {
    return 'Choose whether unused leave carries into the next year';
  }
  if (!isLeaveDays(input.leaveCarryOverMaxDays)) {
    return `The days carried into the next year must be a whole number between 0 and ${MAX_LEAVE_DAYS}`;
  }

  return null;
}

function sameValue(first: unknown, second: unknown) {
  if (Array.isArray(first) && Array.isArray(second)) {
    return (
      first.length === second.length &&
      first.every((value, index) => value === second[index])
    );
  }
  return first === second;
}

/** The fields an admin changed, for the audit log. */
export function settingsChanges(
  before: CompanySettingsValues,
  after: CompanySettingsValues,
): AuditChange[] {
  return SETTINGS_FIELDS.filter(
    (field) => !sameValue(before[field], after[field]),
  ).map((field) => ({ field, from: before[field], to: after[field] }));
}

/** Fills anything a stored record lacks from the shipped defaults. */
export function withDefaults(
  values: Partial<CompanySettingsValues> | null | undefined,
): CompanySettingsValues {
  return {
    companyName: values?.companyName ?? DEFAULT_COMPANY_SETTINGS.companyName,
    currency: tidy(
      values?.currency ?? DEFAULT_COMPANY_SETTINGS.currency,
    ).toUpperCase(),
    workdayStart: values?.workdayStart ?? DEFAULT_COMPANY_SETTINGS.workdayStart,
    workdayEnd: values?.workdayEnd ?? DEFAULT_COMPANY_SETTINGS.workdayEnd,
    lateGraceMinutes:
      values?.lateGraceMinutes ?? DEFAULT_COMPANY_SETTINGS.lateGraceMinutes,
    weekendDays: [
      ...(values?.weekendDays ?? DEFAULT_COMPANY_SETTINGS.weekendDays),
    ],
    departments: [
      ...(values?.departments ?? DEFAULT_COMPANY_SETTINGS.departments),
    ],
    absencePayDays:
      values?.absencePayDays ?? DEFAULT_COMPANY_SETTINGS.absencePayDays,
    latenessPolicy:
      values?.latenessPolicy ?? DEFAULT_COMPANY_SETTINGS.latenessPolicy,
    latenessPayDays:
      values?.latenessPayDays ?? DEFAULT_COMPANY_SETTINGS.latenessPayDays,
    payrollMonthBasis:
      values?.payrollMonthBasis ?? DEFAULT_COMPANY_SETTINGS.payrollMonthBasis,
    payrollDaysPerMonth:
      values?.payrollDaysPerMonth ??
      DEFAULT_COMPANY_SETTINGS.payrollDaysPerMonth,
    leaveAnnualFirstYear:
      values?.leaveAnnualFirstYear ??
      DEFAULT_COMPANY_SETTINGS.leaveAnnualFirstYear,
    leaveAnnualStandard:
      values?.leaveAnnualStandard ??
      DEFAULT_COMPANY_SETTINGS.leaveAnnualStandard,
    leaveAnnualSenior:
      values?.leaveAnnualSenior ?? DEFAULT_COMPANY_SETTINGS.leaveAnnualSenior,
    leaveSeniorAfterYears:
      values?.leaveSeniorAfterYears ??
      DEFAULT_COMPANY_SETTINGS.leaveSeniorAfterYears,
    leaveAnnualWaitingMonths:
      values?.leaveAnnualWaitingMonths ??
      DEFAULT_COMPANY_SETTINGS.leaveAnnualWaitingMonths,
    leaveCasualPerYear:
      values?.leaveCasualPerYear ?? DEFAULT_COMPANY_SETTINGS.leaveCasualPerYear,
    leaveCasualMaxPerRequest:
      values?.leaveCasualMaxPerRequest ??
      DEFAULT_COMPANY_SETTINGS.leaveCasualMaxPerRequest,
    leaveCarryOverEnabled:
      values?.leaveCarryOverEnabled ??
      DEFAULT_COMPANY_SETTINGS.leaveCarryOverEnabled,
    leaveCarryOverMaxDays:
      values?.leaveCarryOverMaxDays ??
      DEFAULT_COMPANY_SETTINGS.leaveCarryOverMaxDays,
  };
}
