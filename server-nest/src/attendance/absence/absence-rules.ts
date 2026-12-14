import { EmploymentStatus } from '../../common/enums/employment-status.enum.js';
import {
  isHolidayDay,
  type HolidayCalendar,
} from '../../holidays/holidays.rules.js';

/** What a day has to be, and who has to be there, for an absence to exist. */
export interface WorkingDayRules {
  weekendDays: readonly number[];
  holidays: HolidayCalendar;
}

export interface AbsenceCandidate {
  employmentStatus: EmploymentStatus;
  isDeleted: boolean;
  joinedOn: Date;
  onApprovedLeave: boolean;
  hasAttendance: boolean;
}

export const ABSENT_REASONS = {
  weekend: 'weekend',
  holiday: 'holiday',
  beforeJoining: 'before joining',
  inactive: 'not active',
  onLeave: 'on approved leave',
  attended: 'already has attendance',
} as const;

export type AbsenceReason =
  (typeof ABSENT_REASONS)[keyof typeof ABSENT_REASONS];

/** Why nobody works on that day, or null when it is a working day. */
export function dayOffReason(
  day: Date,
  rules: WorkingDayRules,
): AbsenceReason | null {
  if (rules.weekendDays.includes(day.getUTCDay()))
    return ABSENT_REASONS.weekend;
  if (isHolidayDay(rules.holidays, day)) return ABSENT_REASONS.holiday;
  return null;
}

/** Nobody works on a weekend or a public holiday. */
export function isWorkingDay(day: Date, rules: WorkingDayRules) {
  return dayOffReason(day, rules) === null;
}

/**
 * Why the employee is not absent on that day, or null when they are. A day
 * before someone joined is not theirs, and a day they worked, took off or were
 * not employed on is not an absence.
 */
export function absenceReason(
  candidate: AbsenceCandidate,
  day: Date,
): AbsenceReason | null {
  if (candidate.isDeleted) return ABSENT_REASONS.inactive;
  if (candidate.employmentStatus !== EmploymentStatus.ACTIVE) {
    return ABSENT_REASONS.inactive;
  }
  if (candidate.joinedOn.getTime() > day.getTime()) {
    return ABSENT_REASONS.beforeJoining;
  }
  if (candidate.onApprovedLeave) return ABSENT_REASONS.onLeave;
  if (candidate.hasAttendance) return ABSENT_REASONS.attended;

  return null;
}
