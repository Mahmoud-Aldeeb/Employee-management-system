import { describe, expect, it } from 'vitest';
import { EmploymentStatus } from '../src/common/enums/employment-status.enum.js';
import { isDeactivated } from '../src/employees/deactivation-rules.js';

const employee = (
  overrides: { isDeleted?: boolean; employmentStatus?: EmploymentStatus } = {},
) => ({
  isDeleted: false,
  employmentStatus: EmploymentStatus.ACTIVE,
  ...overrides,
});

describe('isDeactivated', () => {
  it('keeps an active employee', () => {
    expect(isDeactivated(employee())).toBe(false);
  });

  it('refuses an employee who was deleted', () => {
    expect(isDeactivated(employee({ isDeleted: true }))).toBe(true);
  });

  it('refuses an employee who was marked inactive', () => {
    expect(
      isDeactivated(employee({ employmentStatus: EmploymentStatus.INACTIVE })),
    ).toBe(true);
  });
});
