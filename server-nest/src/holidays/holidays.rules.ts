import type { AuditChange } from '../audit/audit.types.js';

export const MAX_HOLIDAY_NAME_LENGTH = 120;

const DAY_KEY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

/** A holiday as the app stores it: one day, optionally repeated every year. */
export interface HolidayLike {
  name: string;
  date: Date;
  repeatsYearly: boolean;
}

/**
 * The holidays of one company, ready to test any day against. A holiday that
 * repeats every year is remembered by its month and day, so it covers the same
 * date in every year.
 */
export interface HolidayCalendar {
  /** `YYYY-MM-DD` days that are holidays once. */
  dates: ReadonlySet<string>;
  /** `MM-DD` days that are holidays every year. */
  yearly: ReadonlySet<string>;
}

export const NO_HOLIDAYS: HolidayCalendar = {
  dates: new Set<string>(),
  yearly: new Set<string>(),
};

/** `YYYY-MM-DD` of a day the app keeps at UTC midnight. */
export function dayKey(date: Date) {
  return date.toISOString().slice(0, 10);
}

/** `MM-DD` of a day the app keeps at UTC midnight. */
export function monthDayKey(date: Date) {
  return date.toISOString().slice(5, 10);
}

/** The UTC midnight of a `YYYY-MM-DD` day, or null when it is not a real day. */
export function parseDayKey(value: string): Date | null {
  const match = DAY_KEY_PATTERN.exec(value.trim());
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    return null;
  }

  return parsed;
}

/** The UTC midnight of a date, whatever time of day it carries. */
export function startOfUtcDay(date: Date) {
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );
}

export function calendarFrom(
  holidays: readonly HolidayLike[],
): HolidayCalendar {
  const dates = new Set<string>();
  const yearly = new Set<string>();

  for (const holiday of holidays) {
    if (holiday.repeatsYearly) yearly.add(monthDayKey(holiday.date));
    else dates.add(dayKey(holiday.date));
  }

  return { dates, yearly };
}

export function isHolidayDay(calendar: HolidayCalendar, day: Date) {
  return (
    calendar.dates.has(dayKey(day)) || calendar.yearly.has(monthDayKey(day))
  );
}

/** Whether two holidays can fall on the same calendar day in any year. */
export function sameHolidayDay(first: HolidayLike, second: HolidayLike) {
  if (!first.repeatsYearly && !second.repeatsYearly) {
    return dayKey(first.date) === dayKey(second.date);
  }
  return monthDayKey(first.date) === monthDayKey(second.date);
}

export function tidyHolidayName(value: string) {
  return value.trim().replace(/\s+/g, ' ');
}

/**
 * The first thing wrong with a holiday draft, or null when it is usable.
 * `existing` is every other holiday of the company.
 */
export function holidayProblem(
  input: HolidayLike,
  existing: readonly HolidayLike[],
): string | null {
  const name = tidyHolidayName(input.name);
  if (!name) return 'Enter the holiday name';
  if (name.length > MAX_HOLIDAY_NAME_LENGTH) {
    return `The holiday name cannot be longer than ${MAX_HOLIDAY_NAME_LENGTH} characters`;
  }
  if (Number.isNaN(input.date.getTime())) return 'Choose the holiday date';

  const clash = existing.find((holiday) => sameHolidayDay(holiday, input));
  if (clash) {
    return `"${clash.name}" is already a holiday on that day`;
  }

  return null;
}

function sameValue(first: unknown, second: unknown) {
  if (first instanceof Date && second instanceof Date) {
    return dayKey(first) === dayKey(second);
  }
  return first === second;
}

const AUDITED_FIELDS = ['name', 'date', 'repeatsYearly'] as const;

/** The fields an admin changed, for the audit log. */
export function holidayChanges(
  before: HolidayLike,
  after: HolidayLike,
): AuditChange[] {
  return AUDITED_FIELDS.filter(
    (field) => !sameValue(before[field], after[field]),
  ).map((field) => ({
    field,
    from: before[field] instanceof Date ? dayKey(before[field]) : before[field],
    to: after[field] instanceof Date ? dayKey(after[field]) : after[field],
  }));
}
