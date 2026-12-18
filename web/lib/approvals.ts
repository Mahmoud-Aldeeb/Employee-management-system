import { ENGLISH_DISPLAY, type Display } from "@/lib/i18n/display";
import type {
  ApprovalRequest,
  ApprovalStep,
  ApproverPreview,
  LeaveApplication,
  LeaveCancellation,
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
  cancellation?: LeaveCancellation | null;
}

export const LEAVE_STATUS_BADGE: Record<LeaveStatus, string> = {
  APPROVED: "badge-success",
  REJECTED: "badge-danger",
  PENDING: "badge-warning",
  CANCELLED: "bg-slate-100 text-slate-500",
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

export function statusDetail(
  leave: {
    status: LeaveStatus;
    approvals?: readonly ApprovalStep[];
  },
  display: Display = ENGLISH_DISPLAY,
) {
  const steps = leave.approvals ?? [];

  if (leave.status === "CANCELLED") {
    return null;
  }
  if (leave.status === "PENDING") {
    const waiting = steps.find((step) => step.status === "PENDING");
    return waiting
      ? display.t("approvalDetail.waiting", { name: waiting.approverName })
      : null;
  }
  if (leave.status === "REJECTED") {
    const rejected = steps.find((step) => step.status === "REJECTED");
    return rejected
      ? display.t("approvalDetail.rejectedBy", { name: rejected.approverName })
      : null;
  }
  return steps.some((step) => step.auto) ? display.t("approvalDetail.auto") : null;
}

/** What is happening to a leave nobody is approving right now. */
export function cancellationDetail(
  leave: {
    status: LeaveStatus;
    cancellation?: LeaveCancellation | null;
  },
  display: Display = ENGLISH_DISPLAY,
) {
  const cancellation = leave.cancellation;
  if (!cancellation) return null;

  if (cancellation.withdrawn) return display.t("cancellation.withdrawn");
  if (cancellation.status === "PENDING") {
    const waiting = cancellation.approvals.find((step) => step.status === "PENDING");
    return waiting
      ? display.t("cancellation.waitingFor", { name: waiting.approverName })
      : display.t("cancellation.waiting");
  }
  if (leave.status === "CANCELLED") {
    return display.t("cancellation.cancelled");
  }
  if (cancellation.status === "REJECTED") {
    const rejected = cancellation.approvals.find((step) => step.status === "REJECTED");
    return rejected
      ? display.t("cancellation.rejectedBy", { name: rejected.approverName })
      : display.t("cancellation.rejected");
  }
  return null;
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
    cancellation: leave.cancellation ?? null,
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
    cancellation: request.cancellation ?? null,
  };
}

export function joinNames(names: readonly string[], display: Display = ENGLISH_DISPLAY) {
  return names.join(display.t("route.then"));
}

export function describeRoute(preview: ApproverPreview, display: Display = ENGLISH_DISPLAY) {
  if (preview.data.length > 0) {
    return display.t("route.manager", {
      names: joinNames(
        preview.data.map((approver) => approver.name),
        display,
      ),
    });
  }
  if (preview.needsAdmin) {
    return display.t("route.admin");
  }
  return display.t("route.none");
}
