import { LeaveStatus } from '../common/enums/leave-status.enum.js';
import type { ManagerRef } from '../employees/manager-hierarchy.js';

export const AUTOMATIC_APPROVER = 'Automatic';

export type ApprovalDecision = LeaveStatus.APPROVED | LeaveStatus.REJECTED;

export interface ApprovalStepData {
  level: number;
  approverId: string | null;
  approverName: string;
  approverPosition: string;
  status: LeaveStatus;
  decidedAt: Date | null;
  note: string | null;
  auto: boolean;
}

export interface ApprovalState {
  steps: ApprovalStepData[];
  status: LeaveStatus;
  currentApproverId: string | null;
}

export function currentStepOf(steps: readonly ApprovalStepData[]) {
  return steps.find((step) => step.status === LeaveStatus.PENDING);
}

export function openApprovals(
  approvers: readonly ManagerRef[],
  now: Date,
): ApprovalState {
  if (approvers.length === 0) {
    return {
      steps: [
        {
          level: 1,
          approverId: null,
          approverName: AUTOMATIC_APPROVER,
          approverPosition: '',
          status: LeaveStatus.APPROVED,
          decidedAt: now,
          note: null,
          auto: true,
        },
      ],
      status: LeaveStatus.APPROVED,
      currentApproverId: null,
    };
  }

  const steps: ApprovalStepData[] = approvers.map((approver, index) => ({
    level: index + 1,
    approverId: approver.employeeId,
    approverName: approver.name,
    approverPosition: approver.position,
    status: LeaveStatus.PENDING,
    decidedAt: null,
    note: null,
    auto: false,
  }));

  return {
    steps,
    status: LeaveStatus.PENDING,
    currentApproverId: approvers[0].employeeId,
  };
}

export function decideApproval(
  steps: readonly ApprovalStepData[],
  decision: ApprovalDecision,
  note: string | null,
  now: Date,
): ApprovalState {
  const current = currentStepOf(steps);
  if (!current) throw new Error('No step is waiting for a decision');

  const decided = steps.map((step) =>
    step === current
      ? { ...step, status: decision, decidedAt: now, note }
      : step,
  );

  if (decision === LeaveStatus.REJECTED) {
    return {
      steps: decided,
      status: LeaveStatus.REJECTED,
      currentApproverId: null,
    };
  }

  const next = currentStepOf(decided);

  return {
    steps: decided,
    status: next ? LeaveStatus.PENDING : LeaveStatus.APPROVED,
    currentApproverId: next?.approverId ?? null,
  };
}

/**
 * Closes a chain with one decision from someone outside it, such as an admin.
 * The step that was waiting carries the decision and the name of who made it;
 * the steps after it are dropped, because the chain never reached them.
 */
export function forceApproval(
  steps: readonly ApprovalStepData[],
  decision: ApprovalDecision,
  note: string | null,
  now: Date,
  decidedBy: string,
): ApprovalState {
  const waitingIndex = steps.findIndex(
    (step) => step.status === LeaveStatus.PENDING,
  );
  if (waitingIndex === -1) throw new Error('No step is waiting for a decision');

  const decided = steps.slice(0, waitingIndex + 1).map((step, index) =>
    index === waitingIndex
      ? {
          ...step,
          approverName: decidedBy,
          status: decision,
          decidedAt: now,
          note,
        }
      : step,
  );

  return { steps: decided, status: decision, currentApproverId: null };
}
