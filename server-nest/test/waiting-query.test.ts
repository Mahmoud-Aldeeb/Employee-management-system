import { describe, expect, it } from 'vitest';
import { LeaveStatus } from '../src/common/enums/leave-status.enum.js';
import { waitingLongerThan } from '../src/common/utils/waiting.js';

const NOW = new Date('2026-12-17T10:00:00.000Z');
const DAY_MS = 86_400_000;

describe('waitingLongerThan', () => {
  it('keeps only pending requests filed before the cut-off', () => {
    expect(waitingLongerThan(3, NOW)).toEqual({
      status: LeaveStatus.PENDING,
      createdAt: { $lte: new Date(NOW.getTime() - 3 * DAY_MS) },
    });
  });

  it('adds nothing when no day count is asked for', () => {
    expect(waitingLongerThan(undefined, NOW)).toBeUndefined();
    expect(waitingLongerThan(0, NOW)).toBeUndefined();
  });
});
