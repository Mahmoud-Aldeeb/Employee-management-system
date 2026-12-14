import { describe, expect, it } from 'vitest';
import { buildManagerOptions } from '@/lib/managers';
import type { DirectoryEntry } from '@/types';

function person(id: string, overrides: Partial<DirectoryEntry> = {}): DirectoryEntry {
  return {
    id,
    firstName: id.toUpperCase(),
    lastName: 'Test',
    position: 'Developer',
    department: null,
    managerId: null,
    employmentStatus: 'ACTIVE',
    isDeleted: false,
    role: 'EMPLOYEE',
    ...overrides,
  };
}

function editing(entry: DirectoryEntry, managerName?: string) {
  return {
    _id: entry.id,
    id: entry.id,
    managerId: entry.managerId,
    managerName: managerName ?? null,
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
      person('admin', { role: 'ADMIN' }),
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

    const options = buildManagerOptions(everyone, editing(everyone[1]));

    expect(labels(options)).toEqual(['boss', 'peer']);
  });

  it('keeps the current manager listed even when they are no longer eligible', () => {
    const gone = person('gone', { employmentStatus: 'INACTIVE' });
    const me = person('me', { managerId: 'gone' });

    const options = buildManagerOptions(
      [gone, me, person('boss')],
      editing(me, 'GONE Test'),
    );

    expect(options[0]).toEqual({ id: 'gone', label: 'GONE Test' });
    expect(labels(options)).toEqual(['gone', 'boss']);
  });
});
