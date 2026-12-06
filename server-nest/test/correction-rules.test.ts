import { describe, expect, it } from 'vitest';
import { AttendanceStatus } from '../src/common/enums/attendance-status.enum.js';
import { CorrectionType } from '../src/common/enums/correction-type.enum.js';
import { DayType } from '../src/common/enums/day-type.enum.js';
import {
  cairoInstant,
  planCorrection,
  type CorrectionInput,
  type DayRecord,
} from '../src/attendance/corrections/correction-rules.js';

const day = (value: string) => new Date(`${value}T00:00:00.000Z`);
const TODAY = day('2026-12-02');
const TUESDAY = day('2026-12-01');

const record = (overrides: Partial<DayRecord> = {}): DayRecord => ({
  checkIn: new Date('2026-12-01T07:00:00.000Z'),
  checkOut: new Date('2026-12-01T11:00:00.000Z'),
  status: AttendanceStatus.PRESENT,
  workingHours: 4,
  dayType: DayType.HALF_DAY,
  autoClosed: true,
  ...overrides,
});

const input = (overrides: Partial<CorrectionInput> = {}): CorrectionInput => ({
  type: CorrectionType.MISSING_CHECK_OUT,
  date: TUESDAY,
  checkIn: null,
  checkOut: cairoInstant(TUESDAY, '17:30'),
  ...overrides,
});

const problemOf = (
  request: CorrectionInput,
  existing: DayRecord | null,
  today = TODAY,
) => {
  const plan = planCorrection(request, existing, today);
  return plan.ok ? null : plan.problem;
};

describe('cairoInstant', () => {
  it('turns a Cairo clock time into an instant', () => {
    expect(cairoInstant(TUESDAY, '09:30').toISOString()).toBe(
      '2026-12-01T07:30:00.000Z',
    );
    expect(cairoInstant(TUESDAY, '00:00').toISOString()).toBe(
      '2026-11-30T22:00:00.000Z',
    );
  });
});

describe('planCorrection for a missing check-out', () => {
  it('completes a day that the system closed automatically', () => {
    const plan = planCorrection(input(), record(), TODAY);

    expect(plan).toEqual({
      ok: true,
      fields: {
        checkIn: new Date('2026-12-01T07:00:00.000Z'),
        checkOut: new Date('2026-12-01T15:30:00.000Z'),
        status: AttendanceStatus.PRESENT,
        workingHours: 8.5,
        dayType: DayType.FULL_DAY,
      },
    });
  });

  it('completes a day that was left open', () => {
    expect(
      planCorrection(
        input(),
        record({ checkOut: null, workingHours: null, dayType: null, autoClosed: false }),
        TODAY,
      ).ok,
    ).toBe(true);
  });

  it('needs a check-in to complete', () => {
    expect(problemOf(input(), null)).toBe(
      'There is no check-in on this day to complete',
    );
  });

  it('refuses a day that already has a real check-out', () => {
    expect(problemOf(input(), record({ autoClosed: false }))).toBe(
      'This day already has a check-out',
    );
  });

  it('asks for the time and points to Clock Out for today', () => {
    expect(problemOf(input({ checkOut: null }), record())).toBe(
      'Enter the time you left',
    );
    expect(problemOf(input({ date: TODAY }), record())).toBe('Use Clock Out for today');
  });
});

describe('planCorrection for a missing check-in', () => {
  const missing = (overrides: Partial<CorrectionInput> = {}) =>
    input({
      type: CorrectionType.MISSING_CHECK_IN,
      checkIn: cairoInstant(TUESDAY, '09:20'),
      checkOut: cairoInstant(TUESDAY, '17:00'),
      ...overrides,
    });

  it('creates the whole day and marks a late arrival', () => {
    const plan = planCorrection(missing(), null, TODAY);

    expect(plan).toMatchObject({
      ok: true,
      fields: { status: AttendanceStatus.LATE, workingHours: 7.67 },
    });
  });

  it('works the same for a failed location', () => {
    expect(
      planCorrection(missing({ type: CorrectionType.LOCATION_FAILED }), null, TODAY).ok,
    ).toBe(true);
  });

  it('refuses a day that already has a check-in', () => {
    expect(problemOf(missing(), record())).toContain('already has a check-in');
  });

  it('needs the arrival time and, for a past day, the departure time', () => {
    expect(problemOf(missing({ checkIn: null }), null)).toBe('Enter the time you arrived');
    expect(problemOf(missing({ checkOut: null }), null)).toBe('Enter the time you left');
  });

  it('lets today stay open so the employee can still clock out', () => {
    const plan = planCorrection(
      missing({ date: TODAY, checkIn: cairoInstant(TODAY, '09:00'), checkOut: null }),
      null,
      TODAY,
    );

    expect(plan).toMatchObject({
      ok: true,
      fields: { checkOut: null, workingHours: null, dayType: null },
    });
  });
});

describe('planCorrection for a wrong time', () => {
  const wrong = (overrides: Partial<CorrectionInput> = {}) =>
    input({ type: CorrectionType.WRONG_TIME, checkOut: null, ...overrides });

  it('changes only the time that was given and recalculates the day', () => {
    const plan = planCorrection(
      wrong({ checkIn: cairoInstant(TUESDAY, '10:00') }),
      record({ autoClosed: false }),
      TODAY,
    );

    expect(plan).toMatchObject({
      ok: true,
      fields: {
        checkIn: new Date('2026-12-01T08:00:00.000Z'),
        checkOut: new Date('2026-12-01T11:00:00.000Z'),
        status: AttendanceStatus.LATE,
        workingHours: 3,
        dayType: DayType.SHORT_DAY,
      },
    });
  });

  it('needs an existing day and a time to change', () => {
    expect(problemOf(wrong({ checkIn: cairoInstant(TUESDAY, '09:00') }), null)).toBe(
      'There is no attendance on this day to change',
    );
    expect(problemOf(wrong(), record())).toBe('Enter the time you want to change');
  });
});

describe('planCorrection limits', () => {
  it('refuses the future, old days and weekends', () => {
    expect(problemOf(input({ date: day('2026-12-03') }), record())).toBe(
      'You cannot correct a day that has not happened yet',
    );
    expect(problemOf(input({ date: day('2026-11-10') }), record())).toBe(
      'Corrections are limited to the last 14 days',
    );
    expect(problemOf(input({ date: day('2026-11-27') }), record())).toBe(
      'This day is a weekend',
    );
  });

  it('keeps the times on the corrected day and in a sensible order', () => {
    expect(
      problemOf(input({ checkOut: cairoInstant(day('2026-12-02'), '09:00') }), record()),
    ).toBe('The times must fall on the day you are correcting');
    expect(problemOf(input({ checkOut: cairoInstant(TUESDAY, '08:00') }), record())).toBe(
      'The check-out must be after the check-in',
    );
    expect(
      problemOf(
        input({ checkOut: cairoInstant(TUESDAY, '23:59') }),
        record({ checkIn: new Date('2026-11-30T22:30:00.000Z') }),
      ),
    ).toBe('A shift cannot be longer than 16 hours');
  });
});
