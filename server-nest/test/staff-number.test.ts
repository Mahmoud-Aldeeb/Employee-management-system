import { describe, expect, it } from 'vitest';
import {
  formatStaffNumber,
  sameStaffNumber,
  staffNumberProblem,
} from '../src/employees/staff-number.js';

describe('formatStaffNumber', () => {
  it('pads to three digits and keeps counting past them', () => {
    expect(formatStaffNumber(1)).toBe('EMP-001');
    expect(formatStaffNumber(42)).toBe('EMP-042');
    expect(formatStaffNumber(999)).toBe('EMP-999');
    expect(formatStaffNumber(1000)).toBe('EMP-1000');
  });
});

describe('staffNumberProblem', () => {
  it('accepts letters, digits, dashes and slashes', () => {
    expect(staffNumberProblem('EMP-014')).toBeNull();
    expect(staffNumberProblem('2026/HR/7')).toBeNull();
    expect(staffNumberProblem('ab')).toBeNull();
  });

  it('refuses an empty, a one character and a 21 character number', () => {
    expect(staffNumberProblem('')).toMatch(/Enter a staff number/);
    expect(staffNumberProblem('A')).toMatch(/2 to 20/);
    expect(staffNumberProblem('A'.repeat(21))).toMatch(/2 to 20/);
  });

  it('refuses characters a reader would mistype', () => {
    expect(staffNumberProblem('EMP 014')).toMatch(/2 to 20/);
    expect(staffNumberProblem('EMP_014')).toMatch(/2 to 20/);
    expect(staffNumberProblem('-EMP014')).toMatch(/2 to 20/);
  });
});

describe('sameStaffNumber', () => {
  it('ignores the case it was typed in', () => {
    expect(sameStaffNumber('emp-014', 'EMP-014')).toBe(true);
    expect(sameStaffNumber('EMP-014 ', 'EMP-014')).toBe(true);
    expect(sameStaffNumber('EMP-015', 'EMP-014')).toBe(false);
  });
});
