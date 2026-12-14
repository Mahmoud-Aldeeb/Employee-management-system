import { DEPARTMENTS } from '../common/constants/departments.js';

/** The company-wide configuration the owner admin edits from the dashboard. */
export interface CompanySettingsValues {
  companyName: string;
  /** Workday start, `HH:mm` in Cairo time. */
  workdayStart: string;
  /** Workday end, `HH:mm` in Cairo time. */
  workdayEnd: string;
  /** Minutes after the workday start before a check-in counts as late. */
  lateGraceMinutes: number;
  /** Days nobody is expected to work, 0 = Sunday to 6 = Saturday. */
  weekendDays: number[];
  departments: string[];
}

export const SETTINGS_FIELDS = [
  'companyName',
  'workdayStart',
  'workdayEnd',
  'lateGraceMinutes',
  'weekendDays',
  'departments',
] as const;

/**
 * The values the app shipped with before settings existed: a 9:00 workday with
 * no grace, Friday and Saturday off and the original department list. Every
 * install is seeded with them so nothing changes until someone edits them.
 */
export const DEFAULT_COMPANY_SETTINGS: CompanySettingsValues = {
  companyName: 'My Company',
  workdayStart: '09:00',
  workdayEnd: '17:00',
  lateGraceMinutes: 0,
  weekendDays: [5, 6],
  departments: [...DEPARTMENTS],
};
