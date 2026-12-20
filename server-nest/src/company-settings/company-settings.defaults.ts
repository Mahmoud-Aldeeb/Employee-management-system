import { DEPARTMENTS } from '../common/constants/departments.js';
import { LatenessPolicy } from '../common/enums/lateness-policy.enum.js';
import { PayrollMonthBasis } from '../common/enums/payroll-month-basis.enum.js';

/** The company-wide configuration the owner admin edits from the dashboard. */
export interface CompanySettingsValues {
  companyName: string;
  /** The ISO 4217 code every amount is written in, such as `EGP`. */
  currency: string;
  /** Workday start, `HH:mm` in Cairo time. */
  workdayStart: string;
  /** Workday end, `HH:mm` in Cairo time. */
  workdayEnd: string;
  /** Minutes after the workday start before a check-in counts as late. */
  lateGraceMinutes: number;
  /** Days nobody is expected to work, 0 = Sunday to 6 = Saturday. */
  weekendDays: number[];
  departments: string[];
  /** Days of pay one absent day costs in a payroll run. 0 charges nothing. */
  absencePayDays: number;
  /** How a payroll run charges lateness. */
  latenessPolicy: LatenessPolicy;
  /** Days of pay one late day costs, for the per late day policy. */
  latenessPayDays: number;
  /** How a payroll run counts the days of a month. */
  payrollMonthBasis: PayrollMonthBasis;
  /** The days a monthly salary is divided by, when a month is a fixed count. */
  payrollDaysPerMonth: number;
  /** Annual leave days in the employee's first year of service. */
  leaveAnnualFirstYear: number;
  /** Annual leave days a year once the first year is done. */
  leaveAnnualStandard: number;
  /** Annual leave days a year once the long-service threshold is reached. */
  leaveAnnualSenior: number;
  /** Years of service after which the long-service entitlement applies. */
  leaveSeniorAfterYears: number;
  /** Months of service before annual leave may be taken at all. */
  leaveAnnualWaitingMonths: number;
  /** Casual leave days an employee may take in a year. */
  leaveCasualPerYear: number;
  /** Casual leave days one request may cover. */
  leaveCasualMaxPerRequest: number;
  /** Whether days left at the end of a year move into the next one. */
  leaveCarryOverEnabled: boolean;
  /** The most days a year may carry, when carrying is on. */
  leaveCarryOverMaxDays: number;
}

export const SETTINGS_FIELDS = [
  'companyName',
  'currency',
  'workdayStart',
  'workdayEnd',
  'lateGraceMinutes',
  'weekendDays',
  'departments',
  'absencePayDays',
  'latenessPolicy',
  'latenessPayDays',
  'payrollMonthBasis',
  'payrollDaysPerMonth',
  'leaveAnnualFirstYear',
  'leaveAnnualStandard',
  'leaveAnnualSenior',
  'leaveSeniorAfterYears',
  'leaveAnnualWaitingMonths',
  'leaveCasualPerYear',
  'leaveCasualMaxPerRequest',
  'leaveCarryOverEnabled',
  'leaveCarryOverMaxDays',
] as const;

/**
 * The values the app shipped with before settings existed: a 9:00 workday with
 * no grace, Friday and Saturday off and the original department list. Every
 * install is seeded with them so nothing changes until someone edits them.
 *
 * The payroll values keep the arithmetic the app had before payroll runs
 * existed: nothing is charged for absence or lateness, so a run that changes
 * no setting pays basic salary plus allowances minus the deductions already on
 * the salary record.
 *
 * The leave values are the Egyptian statutory ones the app hardcoded before
 * they became settings: 15 days in the first year, 21 after it, 30 after ten
 * years, six months of service before annual leave, and 7 casual days a year
 * with at most 2 in one request. Nothing carries over until someone asks for
 * it, because carrying days is the company's choice, not the law's.
 */
export const DEFAULT_COMPANY_SETTINGS: CompanySettingsValues = {
  companyName: 'My Company',
  currency: 'EGP',
  workdayStart: '09:00',
  workdayEnd: '17:00',
  lateGraceMinutes: 0,
  weekendDays: [5, 6],
  departments: [...DEPARTMENTS],
  absencePayDays: 0,
  latenessPolicy: LatenessPolicy.NONE,
  latenessPayDays: 0,
  payrollMonthBasis: PayrollMonthBasis.FIXED_DAYS,
  payrollDaysPerMonth: 30,
  leaveAnnualFirstYear: 15,
  leaveAnnualStandard: 21,
  leaveAnnualSenior: 30,
  leaveSeniorAfterYears: 10,
  leaveAnnualWaitingMonths: 6,
  leaveCasualPerYear: 7,
  leaveCasualMaxPerRequest: 2,
  leaveCarryOverEnabled: false,
  leaveCarryOverMaxDays: 5,
};
