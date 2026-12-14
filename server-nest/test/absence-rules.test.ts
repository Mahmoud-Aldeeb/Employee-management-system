import { describe, expect, it } from 'vitest';
import {
  absenceReason,
  ABSENT_REASONS,
  isWorkingDay,
} from '../src/attendance/absence/absence-rules.js';
import { EmploymentStatus } from '../src/common/enums/employment-status.enum.js';
import { calendarFrom, NO_HOLIDAYS } from '../src/holidays/holidays.rules.js';

const day = (value: string) => new Date(`${value}T00:00:00.000Z`);

const rules = {
  weekendDays: [5, 6],
  holidays: NO_HOLIDAYS,
};

const candidate = (overrides: Record<string, unknown> = {}) => ({
  employmentStatus: EmploymentStatus.ACTIVE,
  isDeleted: false,
  joinedOn: day('2026-01-01'),
  onApprovedLeave: false,
  hasAttendance: false,
  ...overrides,
});

describe('absence rules', () => {
  it('counts only days that are neither a weekend nor a holiday', () => {
    expect(isWorkingDay(day('2026-12-14'), rules)).toBe(true);
    expect(isWorkingDay(day('2026-12-18'), rules)).toBe(false);
    expect(isWorkingDay(day('2026-12-19'), rules)).toBe(false);
    expect(
      isWorkingDay(day('2026-12-14'), {
        ...rules,
        holidays: calendarFrom([
          {
            name: 'Company offsite',
            date: day('2026-12-14'),
            repeatsYearly: false,
          },
        ]),
      }),
    ).toBe(false);
  });

  it('marks nobody absent when the day is not a working day', () => {
    expect(
      isWorkingDay(day('2026-01-07'), {
        ...rules,
        holidays: calendarFrom([
          {
            name: 'Coptic Christmas',
            date: day('2025-01-07'),
            repeatsYearly: true,
          },
        ]),
      }),
    ).toBe(false);
  });

  it('leaves alone everyone who was not due at work', () => {
    expect(absenceReason(candidate(), day('2026-12-14'))).toBeNull();
    expect(
      absenceReason(candidate({ isDeleted: true }), day('2026-12-14')),
    ).toBe(ABSENT_REASONS.inactive);
    expect(
      absenceReason(
        candidate({ employmentStatus: EmploymentStatus.INACTIVE }),
        day('2026-12-14'),
      ),
    ).toBe(ABSENT_REASONS.inactive);
    expect(
      absenceReason(
        candidate({ joinedOn: day('2026-12-15') }),
        day('2026-12-14'),
      ),
    ).toBe(ABSENT_REASONS.beforeJoining);
    expect(
      absenceReason(candidate({ onApprovedLeave: true }), day('2026-12-14')),
    ).toBe(ABSENT_REASONS.onLeave);
    expect(
      absenceReason(candidate({ hasAttendance: true }), day('2026-12-14')),
    ).toBe(ABSENT_REASONS.attended);
  });
});
