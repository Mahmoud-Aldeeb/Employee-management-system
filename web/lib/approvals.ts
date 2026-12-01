import type {
  ApprovalRequest,
  ApprovalStep,
  ApproverPreview,
  LeaveApplication,
  LeaveStatus,
  LeaveType,
} from "@/types";

export type StepState =
  | "approved"
  | "rejected"
  | "waiting"
  | "upcoming"
  | "skipped";

export interface TrackableLeave {
  id: string;
  type: LeaveType;
  startDate: string;
  endDate: string;
  days?: number;
  reason: string;
  status: LeaveStatus;
  createdAt: string;
  approvals: ApprovalStep[];
  employeeName?: string;
}

export const LEAVE_STATUS_BADGE: Record<LeaveStatus, string> = {
  APPROVED: "badge-success",
  REJECTED: "badge-danger",
  PENDING: "badge-warning",
};

export function stepStates(
  steps: readonly ApprovalStep[],
  status: LeaveStatus,
): StepState[] {
  const waitingIndex = steps.findIndex((step) => step.status === "PENDING");

  return steps.map((step, index) => {
    if (step.status === "APPROVED") return "approved";
    if (step.status === "REJECTED") return "rejected";
    if (status !== "PENDING") return "skipped";
    return index === waitingIndex ? "waiting" : "upcoming";
  });
}

export function statusDetail(leave: {
  status: LeaveStatus;
  approvals?: readonly ApprovalStep[];
}) {
  const steps = leave.approvals ?? [];

  if (leave.status === "PENDING") {
    const waiting = steps.find((step) => step.status === "PENDING");
    return waiting ? `Waiting for ${waiting.approverName}` : null;
  }
  if (leave.status === "REJECTED") {
    const rejected = steps.find((step) => step.status === "REJECTED");
    return rejected ? `Rejected by ${rejected.approverName}` : null;
  }
  return steps.some((step) => step.auto) ? "Approved automatically" : null;
}

export function toTrackable(leave: LeaveApplication): TrackableLeave {
  return {
    id: leave.id ?? leave._id,
    type: leave.type,
    startDate: leave.startDate,
    endDate: leave.endDate,
    days: leave.days,
    reason: leave.reason,
    status: leave.status,
    createdAt: leave.createdAt,
    approvals: leave.approvals ?? [],
    employeeName: leave.employee
      ? `${leave.employee.firstName} ${leave.employee.lastName}`
      : undefined,
  };
}

export function requestToTrackable(request: ApprovalRequest): TrackableLeave {
  return {
    id: request.id,
    type: request.type,
    startDate: request.startDate,
    endDate: request.endDate,
    days: request.days,
    reason: request.reason,
    status: request.status,
    createdAt: request.createdAt,
    approvals: request.approvals,
    employeeName: request.employee?.name,
  };
}

export function joinNames(names: readonly string[]) {
  return names.join(", then ");
}

export function describeRoute(preview: ApproverPreview) {
  if (preview.data.length > 0) {
    return `Your request will be reviewed by ${joinNames(preview.data.map((approver) => approver.name))}.`;
  }
  if (preview.automatic) {
    return "You have no manager, so your request is approved right away.";
  }
  return "Your manager is not available right now. Ask an admin to update your reporting line.";
}
