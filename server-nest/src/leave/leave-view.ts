import { LeaveStatus } from '../common/enums/leave-status.enum.js';
import { cancellationRequestProblem, withdrawalProblem } from './cancellation.js';
import type { ApprovalStep } from './schemas/approval-step.schema.js';

export interface CancellationView {
  status: LeaveStatus;
  requestedAt: Date;
  reason: string;
  withdrawn: boolean;
  approvals: ApprovalStep[];
  decidedAt: Date | null;
}

interface ViewableLeave {
  status: LeaveStatus;
  startDate: Date;
  employeeId: unknown;
  cancellation?: {
    status: LeaveStatus;
    requestedAt: Date;
    reason: string;
    withdrawn: boolean;
    approvals: ApprovalStep[];
    decidedAt: Date | null;
  } | null;
}

export function cancellationView(leave: ViewableLeave): CancellationView | null {
  const cancellation = leave.cancellation;
  if (!cancellation) return null;

  return {
    status: cancellation.status,
    requestedAt: cancellation.requestedAt,
    reason: cancellation.reason,
    withdrawn: cancellation.withdrawn,
    approvals: cancellation.approvals ?? [],
    decidedAt: cancellation.decidedAt ?? null,
  };
}

/** Whether this viewer is the employee the leave belongs to. */
export function isOwnLeave(leave: ViewableLeave, employeeId: string | null) {
  return employeeId !== null && String(leave.employeeId) === employeeId;
}

export function canWithdraw(leave: ViewableLeave, employeeId: string | null) {
  return isOwnLeave(leave, employeeId) && withdrawalProblem(leave) === null;
}

export function canRequestCancellation(
  leave: ViewableLeave,
  employeeId: string | null,
  today: Date,
) {
  return (
    isOwnLeave(leave, employeeId) &&
    cancellationRequestProblem(leave, today) === null
  );
}
