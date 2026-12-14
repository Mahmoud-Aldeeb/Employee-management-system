import { describe, expect, it } from 'vitest';
import {
  calendarFrom,
  dayKey,
  holidayChanges,
  holidayProblem,
  isHolidayDay,
  parseDayKey,
  sameHolidayDay,
  type HolidayLike,
} from '../src/holidays/holidays.rules.js';

const day = (value: string) => new Date(`${value}T00:00:00.000Z`);

const holiday = (
  name: string,
  date: string,
  repeatsYearly = false,
): HolidayLike => ({ name, date: day(date), repeatsYearly });

describe('holiday rules', () => {
  it('reads a day and refuses a day that does not exist', () => {
    expect(dayKey(parseDayKey('2027-01-07')!)).toBe('2027-01-07');
    expect(parseDayKey('2027-02-30')).toBeNull();
    expect(parseDayKey('07-01-2027')).toBeNull();
    expect(parseDayKey('')).toBeNull();
  });

  it('matches a one-off holiday on its own day only', () => {
    const calendar = calendarFrom([holiday('Company offsite', '2026-12-09')]);

    expect(isHolidayDay(calendar, day('2026-12-09'))).toBe(true);
    expect(isHolidayDay(calendar, day('2026-12-10'))).toBe(false);
    expect(isHolidayDay(calendar, day('2027-12-09'))).toBe(false);
  });

  it('matches a yearly holiday on that day in every year', () => {
    const calendar = calendarFrom([
      holiday('Coptic Christmas', '2026-01-07', true),
    ]);

    expect(isHolidayDay(calendar, day('2026-01-07'))).toBe(true);
    expect(isHolidayDay(calendar, day('2027-01-07'))).toBe(true);
    expect(isHolidayDay(calendar, day('2031-01-07'))).toBe(true);
    expect(isHolidayDay(calendar, day('2027-01-08'))).toBe(false);
  });

  it('keeps the two kinds of holiday apart in one calendar', () => {
    const calendar = calendarFrom([
      holiday('Company offsite', '2026-12-09'),
      holiday('Labour Day', '2026-05-01', true),
    ]);

    expect(calendar.dates.size).toBe(1);
    expect(calendar.yearly.size).toBe(1);
    expect(isHolidayDay(calendar, day('2027-05-01'))).toBe(true);
  });

  it('knows which holidays can land on the same day', () => {
    expect(
      sameHolidayDay(holiday('A', '2026-12-09'), holiday('B', '2026-12-09')),
    ).toBe(true);
    expect(
      sameHolidayDay(holiday('A', '2026-12-09'), holiday('B', '2027-12-09')),
    ).toBe(false);
    expect(
      sameHolidayDay(
        holiday('A', '2026-12-09', true),
        holiday('B', '2027-12-09'),
      ),
    ).toBe(true);
    expect(
      sameHolidayDay(
        holiday('A', '2026-12-09', true),
        holiday('B', '2026-12-10', true),
      ),
    ).toBe(false);
  });

  it('refuses an empty name, a long name and a day already taken', () => {
    const existing = [holiday('Coptic Christmas', '2026-01-07', true)];

    expect(holidayProblem(holiday('   ', '2026-12-09'), existing)).toBe(
      'Enter the holiday name',
    );
    expect(
      holidayProblem(holiday('x'.repeat(121), '2026-12-09'), existing),
    ).toContain('cannot be longer than 120');
    expect(
      holidayProblem(holiday('Another Christmas', '2027-01-07'), existing),
    ).toBe('"Coptic Christmas" is already a holiday on that day');
    expect(
      holidayProblem(holiday('National Day', '2027-01-07'), existing),
    ).toBe('"Coptic Christmas" is already a holiday on that day');
  });

  it('accepts a free day and tidies the name it keeps', () => {
    expect(
      holidayProblem(holiday('  Company   offsite ', '2026-12-09'), []),
    ).toBeNull();
  });

  it('describes what an edit changed', () => {
    const before = holiday('Coptic Christmas', '2026-01-07', true);
    const after = holiday('Coptic Christmas', '2027-01-07', false);

    expect(holidayChanges(before, after)).toEqual([
      { field: 'date', from: '2026-01-07', to: '2027-01-07' },
      { field: 'repeatsYearly', from: true, to: false },
    ]);
    expect(holidayChanges(before, { ...before })).toEqual([]);
  });
});
