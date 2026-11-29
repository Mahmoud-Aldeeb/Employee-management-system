import { describe, expect, it } from 'vitest';
import {
  findHierarchyProblem,
  managersAbove,
  MAX_MANAGER_LEVELS,
  subtreeHeight,
  type ManagerLinks,
} from '../src/employees/manager-hierarchy.js';

function chain(length: number): ManagerLinks {
  return new Map(
    Array.from({ length }, (_, index) => [
      `e${index}`,
      index === 0 ? null : `e${index - 1}`,
    ]),
  );
}

describe('managersAbove', () => {
  it('lists the managers from the direct one to the top', () => {
    expect(managersAbove(chain(4), 'e3')).toEqual(['e2', 'e1', 'e0']);
  });

  it('is empty for someone without a manager or an unknown id', () => {
    expect(managersAbove(chain(2), 'e0')).toEqual([]);
    expect(managersAbove(chain(2), 'missing')).toEqual([]);
  });

  it('stops instead of looping on corrupt data', () => {
    const links: ManagerLinks = new Map([
      ['a', 'b'],
      ['b', 'a'],
    ]);

    expect(managersAbove(links, 'a')).toEqual(['b']);
  });
});

describe('subtreeHeight', () => {
  it('counts the levels below an employee', () => {
    expect(subtreeHeight(chain(4), 'e0')).toBe(3);
    expect(subtreeHeight(chain(4), 'e2')).toBe(1);
    expect(subtreeHeight(chain(4), 'e3')).toBe(0);
  });

  it('uses the deepest branch', () => {
    const links: ManagerLinks = new Map([
      ['boss', null],
      ['a', 'boss'],
      ['b', 'boss'],
      ['b1', 'b'],
      ['b2', 'b1'],
    ]);

    expect(subtreeHeight(links, 'boss')).toBe(3);
  });
});

describe('findHierarchyProblem', () => {
  it('accepts a normal assignment', () => {
    expect(findHierarchyProblem(chain(3), 'x', 'e2')).toBeNull();
    expect(findHierarchyProblem(chain(3), null, 'e0')).toBeNull();
  });

  it('rejects an employee as their own manager', () => {
    expect(findHierarchyProblem(chain(3), 'e1', 'e1')).toBe(
      'An employee cannot be their own manager',
    );
  });

  it('rejects a loop', () => {
    expect(findHierarchyProblem(chain(3), 'e0', 'e2')).toBe(
      'This would create a reporting loop',
    );
  });

  it('allows moving someone up the chain', () => {
    expect(findHierarchyProblem(chain(4), 'e3', 'e0')).toBeNull();
  });

  it('limits how many managers a person can have above them', () => {
    const full = chain(MAX_MANAGER_LEVELS + 1);

    expect(
      findHierarchyProblem(full, null, `e${MAX_MANAGER_LEVELS - 1}`),
    ).toBeNull();
    expect(
      findHierarchyProblem(full, null, `e${MAX_MANAGER_LEVELS}`),
    ).toBe(
      `The reporting chain cannot be longer than ${MAX_MANAGER_LEVELS} levels`,
    );
  });

  it('counts the people below the employee that is being moved', () => {
    const links: ManagerLinks = new Map([
      ...chain(4),
      ['x', null],
      ['x1', 'x'],
      ['x2', 'x1'],
    ]);

    expect(findHierarchyProblem(links, 'x', 'e3')).toBe(
      `The reporting chain cannot be longer than ${MAX_MANAGER_LEVELS} levels`,
    );
    expect(findHierarchyProblem(links, 'x', 'e1')).toBeNull();
  });
});
