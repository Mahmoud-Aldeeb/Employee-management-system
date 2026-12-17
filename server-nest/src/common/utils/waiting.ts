import { LeaveStatus } from '../enums/leave-status.enum.js';

const DAY_MS = 86_400_000;

/**
 * The filter behind "waiting more than N days": requests that are still pending
 * and were filed at least that long ago. Undefined when no day count is asked
 * for, so a caller can fall back to its own status filter.
 */
export function waitingLongerThan(days: number | undefined, now = new Date()) {
  if (!days) return undefined;

  return {
    status: LeaveStatus.PENDING,
    createdAt: { $lte: new Date(now.getTime() - days * DAY_MS) },
  };
}
