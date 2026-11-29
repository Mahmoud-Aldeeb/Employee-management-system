import { describe, expect, it } from 'vitest';
import { buildManagerOptions } from '@/lib/managers';
import type { Employee } from '@/types';

function person(id: string, overrides: Partial<Employee> = {}): Employee {
  return {
    _id: id,
    id,
    firstName: id.toUpperCase(),
    lastName: 'Test',
    email: `${id}@test.local`,
    phone: '0100',
    position: 'Developer',
    basicSalary: 0,
    allowances: 0,
    deductions: 0,
    employmentStatus: 'ACTIVE',
    joinDate: '2026-01-01T00:00:00.000Z',
    isDeleted: false,
    bio: '',
    managerId: null,
    user: { email: `${id}@test.local`, role: 'EMPLOYEE' },
    ...overrides,
  };
}

const labels = (options: ReturnType<typeof buildManagerOptions>) =>
  options.map((option) => option.id);

describe('buildManagerOptions', () => {
  it('lists active employees sorted by name', () => {
    const options = buildManagerOptions([person('b'), person('a')]);

    expect(labels(options)).toEqual(['a', 'b']);
    expect(options[0].label).toBe('A Test · Developer');
  });

  it('leaves out admins, inactive and deactivated people', () => {
    const options = buildManagerOptions([
      person('ok'),
      person('admin', { user: { email: 'a@test.local', role: 'ADMIN' } }),
      person('inactive', { employmentStatus: 'INACTIVE' }),
      person('deleted', { isDeleted: true }),
    ]);

    expect(labels(options)).toEqual(['ok']);
  });

  it('leaves out the employee being edited and everyone below them', () => {
    const everyone = [
      person('boss'),
      person('me', { managerId: 'boss' }),
      person('child', { managerId: 'me' }),
      person('grandchild', { managerId: 'child' }),
      person('peer', { managerId: 'boss' }),
    ];

    const options = buildManagerOptions(everyone, everyone[1]);

    expect(labels(options)).toEqual(['boss', 'peer']);
  });

  it('keeps the current manager listed even when they are no longer eligible', () => {
    const gone = person('gone', { employmentStatus: 'INACTIVE' });
    const me = person('me', { managerId: 'gone', managerName: 'GONE Test' });

    const options = buildManagerOptions([gone, me, person('boss')], me);

    expect(options[0]).toEqual({ id: 'gone', label: 'GONE Test' });
    expect(labels(options)).toEqual(['gone', 'boss']);
  });
});
