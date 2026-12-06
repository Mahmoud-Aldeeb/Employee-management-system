import { AttendanceStatus } from '../common/enums/attendance-status.enum.js';
import { DayType } from '../common/enums/day-type.enum.js';
import { cairoMinutesOfDay } from '../common/utils/cairo-time.js';

export const LATE_AFTER_MINUTES = 9 * 60;

const HOUR_MS = 3_600_000;

export function statusFor(checkIn: Date) {
  return cairoMinutesOfDay(checkIn) > LATE_AFTER_MINUTES
    ? AttendanceStatus.LATE
    : AttendanceStatus.PRESENT;
}

export function dayTypeFor(hours: number) {
  if (hours >= 8) return DayType.FULL_DAY;
  if (hours >= 6) return DayType.THREE_QUARTER_DAY;
  if (hours >= 4) return DayType.HALF_DAY;
  return DayType.SHORT_DAY;
}

export function hoursBetween(from: Date, to: Date) {
  return Number(((to.getTime() - from.getTime()) / HOUR_MS).toFixed(2));
}
