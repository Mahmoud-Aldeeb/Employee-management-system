import {
  NO_HOLIDAYS,
  type HolidayCalendar,
} from '../../holidays/holidays.rules.js';

export interface LeavePolicy {
  annualFirstYear: number;
  annualStandard: number;
  annualSenior: number;
  seniorAfterYears: number;
  annualWaitingMonths: number;
  casualPerYear: number;
  casualMaxPerRequest: number;
  weekendDays: readonly number[];
  /** The public holidays of the company, which are never working days. */
  holidays: HolidayCalendar;
}

export const EGYPT_LEAVE_POLICY: LeavePolicy = {
  annualFirstYear: 15,
  annualStandard: 21,
  annualSenior: 30,
  seniorAfterYears: 10,
  annualWaitingMonths: 6,
  casualPerYear: 7,
  casualMaxPerRequest: 2,
  weekendDays: [5, 6],
  holidays: NO_HOLIDAYS,
};

/** The statutory policy with the company's own weekend days and holidays. */
export function leavePolicyFrom(
  company: { weekendDays: readonly number[] },
  holidays: HolidayCalendar = NO_HOLIDAYS,
): LeavePolicy {
  return {
    ...EGYPT_LEAVE_POLICY,
    weekendDays: [...company.weekendDays],
    holidays,
  };
}
