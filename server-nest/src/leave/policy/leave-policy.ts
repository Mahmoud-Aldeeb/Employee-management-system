import type { CompanySettingsValues } from '../../company-settings/company-settings.defaults.js';
import { DEFAULT_COMPANY_SETTINGS } from '../../company-settings/company-settings.defaults.js';
import {
  NO_HOLIDAYS,
  type HolidayCalendar,
} from '../../holidays/holidays.rules.js';

/**
 * The leave rules the app works by: the company's own entitlement numbers, its
 * weekend days and its public holidays.
 */
export interface LeavePolicy {
  annualFirstYear: number;
  annualStandard: number;
  annualSenior: number;
  seniorAfterYears: number;
  annualWaitingMonths: number;
  casualPerYear: number;
  casualMaxPerRequest: number;
  /** Whether unused days move into the next year, and the most that may. */
  carryOver: { enabled: boolean; maxDays: number };
  weekendDays: readonly number[];
  /** The public holidays of the company, which are never working days. */
  holidays: HolidayCalendar;
}

/** The settings a policy is built from. */
export type LeaveRules = Pick<
  CompanySettingsValues,
  | 'weekendDays'
  | 'leaveAnnualFirstYear'
  | 'leaveAnnualStandard'
  | 'leaveAnnualSenior'
  | 'leaveSeniorAfterYears'
  | 'leaveAnnualWaitingMonths'
  | 'leaveCasualPerYear'
  | 'leaveCasualMaxPerRequest'
  | 'leaveCarryOverEnabled'
  | 'leaveCarryOverMaxDays'
>;

/** The company's leave rules, with its weekend days and holidays. */
export function leavePolicyFrom(
  company: LeaveRules,
  holidays: HolidayCalendar = NO_HOLIDAYS,
): LeavePolicy {
  return {
    annualFirstYear: company.leaveAnnualFirstYear,
    annualStandard: company.leaveAnnualStandard,
    annualSenior: company.leaveAnnualSenior,
    seniorAfterYears: company.leaveSeniorAfterYears,
    annualWaitingMonths: company.leaveAnnualWaitingMonths,
    casualPerYear: company.leaveCasualPerYear,
    casualMaxPerRequest: company.leaveCasualMaxPerRequest,
    carryOver: {
      enabled: company.leaveCarryOverEnabled,
      maxDays: company.leaveCarryOverMaxDays,
    },
    weekendDays: [...company.weekendDays],
    holidays,
  };
}

/**
 * The policy an install has before anyone edits it: the Egyptian statutory
 * numbers, which are also the shipped settings defaults.
 */
export const EGYPT_LEAVE_POLICY: LeavePolicy = leavePolicyFrom(
  DEFAULT_COMPANY_SETTINGS,
);
