import type { AttendanceStatus } from '../../common/enums/attendance-status.enum.js';
import type { DayType } from '../../common/enums/day-type.enum.js';
import { CorrectionType } from '../../common/enums/correction-type.enum.js';
import { cairoDay, cairoDayStart } from '../../common/utils/cairo-time.js';
import {
  isHolidayDay,
  NO_HOLIDAYS,
  type HolidayCalendar,
} from '../../holidays/holidays.rules.js';
import { EGYPT_LEAVE_POLICY } from '../../leave/policy/leave-policy.js';
import {
  dayTypeFor,
  hoursBetween,
  LATE_AFTER_MINUTES,
  statusFor,
} from '../attendance-rules.js';

export const CORRECTION_WINDOW_DAYS = 14;
export const MAX_SHIFT_HOURS = 16;

/** The company rules a correction is checked against. */
export interface WorkdayRules {
  weekendDays: readonly number[];
  lateAfterMinutes: number;
  holidays: HolidayCalendar;
}

/** Used when no company settings record can be read. */
export const DEFAULT_WORKDAY_RULES: WorkdayRules = {
  weekendDays: EGYPT_LEAVE_POLICY.weekendDays,
  lateAfterMinutes: LATE_AFTER_MINUTES,
  holidays: NO_HOLIDAYS,
};

const DAY_MS = 86_400_000;

export interface DayRecord {
  checkIn: Date | null;
  checkOut: Date | null;
  status: AttendanceStatus;
  workingHours: number | null;
  dayType: DayType | null;
  autoClosed: boolean;
}

export type AttendanceFields = Omit<DayRecord, 'autoClosed'>;

export interface CorrectionInput {
  type: CorrectionType;
  date: Date;
  checkIn: Date | null;
  checkOut: Date | null;
}

export type CorrectionPlan =
  | { ok: true; fields: AttendanceFields }
  | { ok: false; problem: string };

const fail = (problem: string): CorrectionPlan => ({ ok: false, problem });

export function cairoInstant(date: Date, time: string) {
  const [hours, minutes] = time.split(':').map(Number);

  return new Date(cairoDayStart(date).getTime() + (hours * 60 + minutes) * 60_000);
}

function findDayProblem(date: Date, today: Date, workday: WorkdayRules) {
  if (date.getTime() > today.getTime()) {
    return 'You cannot correct a day that has not happened yet';
  }
  if ((today.getTime() - date.getTime()) / DAY_MS > CORRECTION_WINDOW_DAYS) {
    return `Corrections are limited to the last ${CORRECTION_WINDOW_DAYS} days`;
  }
  if (workday.weekendDays.includes(date.getUTCDay())) {
    return 'This day is a weekend';
  }
  if (isHolidayDay(workday.holidays, date)) {
    return 'This day is a public holiday';
  }
  return null;
}

function finalize(
  checkIn: Date,
  checkOut: Date | null,
  date: Date,
  workday: WorkdayRules,
): CorrectionPlan {
  const onTheDay = (instant: Date) =>
    cairoDay(instant).getTime() === date.getTime();

  if (!onTheDay(checkIn) || (checkOut && !onTheDay(checkOut))) {
    return fail('The times must fall on the day you are correcting');
  }
  if (!checkOut) {
    return {
      ok: true,
      fields: {
        checkIn,
        checkOut: null,
        status: statusFor(checkIn, workday.lateAfterMinutes),
        workingHours: null,
        dayType: null,
      },
    };
  }
  if (checkOut.getTime() <= checkIn.getTime()) {
    return fail('The check-out must be after the check-in');
  }

  const hours = hoursBetween(checkIn, checkOut);
  if (hours > MAX_SHIFT_HOURS) {
    return fail(`A shift cannot be longer than ${MAX_SHIFT_HOURS} hours`);
  }

  return {
    ok: true,
    fields: {
      checkIn,
      checkOut,
      status: statusFor(checkIn, workday.lateAfterMinutes),
      workingHours: hours,
      dayType: dayTypeFor(hours),
    },
  };
}

export function planCorrection(
  input: CorrectionInput,
  existing: DayRecord | null,
  today: Date,
  workday: WorkdayRules = DEFAULT_WORKDAY_RULES,
): CorrectionPlan {
  const dayProblem = findDayProblem(input.date, today, workday);
  if (dayProblem) return fail(dayProblem);

  const isPast = input.date.getTime() < today.getTime();

  switch (input.type) {
    case CorrectionType.MISSING_CHECK_OUT: {
      if (!existing?.checkIn) {
        return fail('There is no check-in on this day to complete');
      }
      if (!isPast) return fail('Use Clock Out for today');
      if (existing.checkOut && !existing.autoClosed) {
        return fail('This day already has a check-out');
      }
      if (!input.checkOut) return fail('Enter the time you left');
      return finalize(existing.checkIn, input.checkOut, input.date, workday);
    }
    case CorrectionType.MISSING_CHECK_IN:
    case CorrectionType.LOCATION_FAILED: {
      if (existing?.checkIn) {
        return fail('This day already has a check-in. Use "Wrong time" to change it');
      }
      if (!input.checkIn) return fail('Enter the time you arrived');
      if (!input.checkOut && isPast) return fail('Enter the time you left');
      return finalize(input.checkIn, input.checkOut, input.date, workday);
    }
    case CorrectionType.WRONG_TIME: {
      if (!existing?.checkIn) {
        return fail('There is no attendance on this day to change');
      }
      if (!input.checkIn && !input.checkOut) {
        return fail('Enter the time you want to change');
      }
      const checkOut = input.checkOut ?? existing.checkOut;
      if (!checkOut && isPast) return fail('Enter the time you left');
      return finalize(
        input.checkIn ?? existing.checkIn,
        checkOut,
        input.date,
        workday,
      );
    }
  }
}
