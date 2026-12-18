import { describe, expect, it } from 'vitest';
import {
  canCorrectDay,
  describeCorrectionRoute,
  describeProposal,
  describeSnapshot,
  fieldsFor,
  formatHours,
  isWeekendKey,
  latestWorkday,
  pendingDayKeys,
  suggestedType,
  windowStart,
} from '@/lib/corrections';
import type { AttendanceCorrection, AttendanceRecord } from '@/types';

const TODAY = '2026-12-02';

const record = (overrides: Partial<AttendanceRecord> = {}): AttendanceRecord => ({
  _id: 'a1',
  employeeId: 'e1',
  date: '2026-12-01T00:00:00.000Z',
  checkIn: '2026-12-01T07:00:00.000Z',
  checkOut: '2026-12-01T15:00:00.000Z',
  status: 'PRESENT',
  workingHours: 8,
  dayType: 'Full Day',
  ...overrides,
});

describe('canCorrectDay', () => {
  it('allows workdays from the last 14 days up to today', () => {
    expect(canCorrectDay('2026-12-01', TODAY)).toBe(true);
    expect(canCorrectDay(TODAY, TODAY)).toBe(true);
    expect(canCorrectDay('2026-11-18', TODAY)).toBe(true);
  });

  it('refuses the future, old days and weekends', () => {
    expect(canCorrectDay('2026-12-03', TODAY)).toBe(false);
    expect(canCorrectDay('2026-11-17', TODAY)).toBe(false);
    expect(canCorrectDay('2026-11-27', TODAY)).toBe(false);
    expect(canCorrectDay('2026-11-28', TODAY)).toBe(false);
  });
});

describe('days', () => {
  it('knows the Egyptian weekend', () => {
    expect(isWeekendKey('2026-11-27')).toBe(true);
    expect(isWeekendKey('2026-11-28')).toBe(true);
    expect(isWeekendKey('2026-11-29')).toBe(false);
  });

  it('follows the company weekend days', () => {
    const saturdayAndSunday = [6, 0];

    expect(isWeekendKey('2026-11-27', saturdayAndSunday)).toBe(false);
    expect(isWeekendKey('2026-11-29', saturdayAndSunday)).toBe(true);
    expect(latestWorkday('2026-11-30', saturdayAndSunday)).toBe('2026-11-27');
    expect(canCorrectDay('2026-11-27', TODAY, saturdayAndSunday)).toBe(true);
    expect(canCorrectDay('2026-11-29', TODAY, saturdayAndSunday)).toBe(false);
  });

  it('finds the latest workday before today', () => {
    expect(latestWorkday('2026-11-30')).toBe('2026-11-29');
    expect(latestWorkday('2026-11-29')).toBe('2026-11-26');
  });

  it('starts the window 14 days back', () => {
    expect(windowStart(TODAY)).toBe('2026-11-18');
  });
});

describe('fieldsFor', () => {
  it('asks only for what each kind of problem needs', () => {
    expect(fieldsFor('MISSING_CHECK_OUT', false)).toEqual({ checkIn: 'hidden', checkOut: 'required' });
    expect(fieldsFor('WRONG_TIME', false)).toEqual({ checkIn: 'optional', checkOut: 'optional' });
    expect(fieldsFor('MISSING_CHECK_IN', false)).toEqual({ checkIn: 'required', checkOut: 'required' });
    expect(fieldsFor('LOCATION_FAILED', true)).toEqual({ checkIn: 'required', checkOut: 'optional' });
  });
});

describe('suggestedType', () => {
  it('suggests the likely problem from the record', () => {
    expect(suggestedType(undefined)).toBe('MISSING_CHECK_IN');
    expect(suggestedType(record({ autoClosed: true }))).toBe('MISSING_CHECK_OUT');
    expect(suggestedType(record({ checkOut: null }))).toBe('MISSING_CHECK_OUT');
    expect(suggestedType(record())).toBe('WRONG_TIME');
    expect(suggestedType(record({ checkOut: null }), true)).toBe('WRONG_TIME');
  });
});

describe('describing a correction', () => {
  it('shows the requested times in Cairo time', () => {
    expect(
      describeProposal({
        proposedCheckIn: '2026-12-01T07:00:00.000Z',
        proposedCheckOut: '2026-12-01T15:30:00.000Z',
      }),
    ).toBe('In 09:00 · Out 17:30');
    expect(
      describeProposal({ proposedCheckIn: null, proposedCheckOut: '2026-12-01T15:30:00.000Z' }),
    ).toBe('Out 17:30');
    expect(describeProposal({ proposedCheckIn: null, proposedCheckOut: null })).toBe('—');
  });

  it('shows a day before and after', () => {
    expect(
      describeSnapshot({
        checkIn: '2026-12-01T07:00:00.000Z',
        checkOut: '2026-12-01T11:00:00.000Z',
        status: 'LATE',
        workingHours: 4,
        dayType: 'Half Day',
        autoClosed: true,
      }),
    ).toBe('09:00 → 13:00 · 4h 0m (closed automatically)');
    expect(describeSnapshot(null)).toBe('No record');
    expect(formatHours(8.67)).toBe('8h 40m');
    expect(formatHours(null)).toBe('—');
  });

  it('names who reviews the request', () => {
    expect(
      describeCorrectionRoute({ data: [{ name: 'Mona Hassan', position: 'Lead' }], needsAdmin: false }),
    ).toBe('Mona Hassan will review this request.');
    expect(describeCorrectionRoute({ data: [], needsAdmin: true })).toBe(
      'You have no manager, so an administrator will review this request.',
    );
    expect(describeCorrectionRoute({ data: [], needsAdmin: false })).toContain('not available');
  });
});

describe('pendingDayKeys', () => {
  it('collects the days that already have a pending request', () => {
    const base: Omit<AttendanceCorrection, 'date' | 'status'> = {
      id: 'c1',
      type: 'WRONG_TIME',
      reason: 'x',
      evidenceUrl: null,
      proposedCheckIn: null,
      proposedCheckOut: null,
      createdAt: '2026-12-02T08:00:00.000Z',
      approvals: [],
      previous: null,
      applied: null,
    };
    const corrections: AttendanceCorrection[] = [
      { ...base, date: '2026-12-01T00:00:00.000Z', status: 'PENDING' },
      { ...base, id: 'c2', date: '2026-11-30T00:00:00.000Z', status: 'APPROVED' },
    ];

    expect([...pendingDayKeys(corrections)]).toEqual(['2026-12-01']);
  });
});
