import { DEPARTMENTS } from '../common/constants/departments.js';
import { LatenessPolicy } from '../common/enums/lateness-policy.enum.js';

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
  /** The days a monthly salary is divided by to get the daily rate. */
  payrollDaysPerMonth: number;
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
  'payrollDaysPerMonth',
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
  payrollDaysPerMonth: 30,
};
