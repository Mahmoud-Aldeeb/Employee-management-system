import { LeaveStatus } from '../common/enums/leave-status.enum.js';

export const CANCELLATION_REASON_MAX = 300;

export interface CancellableLeave {
  status: LeaveStatus;
  startDate: Date;
  cancellation?: { status: LeaveStatus } | null;
}

/**
 * A request that is still waiting for its first decision belongs to the
 * employee: withdrawing it needs nobody's approval.
 */
export function withdrawalProblem(leave: CancellableLeave): string | null {
  if (leave.status === LeaveStatus.CANCELLED) {
    return 'This request is already cancelled';
  }
  if (leave.status !== LeaveStatus.PENDING) {
    return 'Only a request that is still waiting for approval can be withdrawn';
  }

  return null;
}

/**
 * An approved leave gives its days back only through the approval chain, so
 * the managers who granted it decide whether they come back. A leave that has
 * started is left alone: its days are already spent, and part of a range is
 * not something the balance can take back.
 */
export function cancellationRequestProblem(
  leave: CancellableLeave,
  today: Date,
): string | null {
  if (leave.status === LeaveStatus.CANCELLED) {
    return 'This leave is already cancelled';
  }
  if (leave.status === LeaveStatus.PENDING) {
    return 'This request is still waiting for approval: withdraw it instead';
  }
  if (leave.status !== LeaveStatus.APPROVED) {
    return 'Only an approved leave can be cancelled';
  }
  if (leave.cancellation?.status === LeaveStatus.PENDING) {
    return 'A cancellation of this leave is already waiting for approval';
  }
  if (leave.startDate.getTime() <= today.getTime()) {
    return 'A leave that has already started cannot be cancelled';
  }

  return null;
}

export function tidyCancellationReason(reason: string | undefined) {
  return (reason ?? '').trim().slice(0, CANCELLATION_REASON_MAX);
}
