import { describe, expect, it } from 'vitest';
import { AttendanceStatus } from '../src/common/enums/attendance-status.enum.js';
import { DayType } from '../src/common/enums/day-type.enum.js';
import {
  dayTypeFor,
  hoursBetween,
  statusFor,
} from '../src/attendance/attendance-rules.js';

describe('attendance rules', () => {
  it('marks an arrival after nine in Cairo as late', () => {
    expect(statusFor(new Date('2026-12-01T07:00:00.000Z'))).toBe(
      AttendanceStatus.PRESENT,
    );
    expect(statusFor(new Date('2026-12-01T07:01:00.000Z'))).toBe(
      AttendanceStatus.LATE,
    );
  });

  it('names the day by the hours worked', () => {
    expect(dayTypeFor(8)).toBe(DayType.FULL_DAY);
    expect(dayTypeFor(7.99)).toBe(DayType.THREE_QUARTER_DAY);
    expect(dayTypeFor(4)).toBe(DayType.HALF_DAY);
    expect(dayTypeFor(3.5)).toBe(DayType.SHORT_DAY);
  });

  it('measures hours with two decimals', () => {
    expect(
      hoursBetween(
        new Date('2026-12-01T07:00:00.000Z'),
        new Date('2026-12-01T15:20:00.000Z'),
      ),
    ).toBe(8.33);
  });
});
