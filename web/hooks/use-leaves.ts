import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useInfiniteList } from "@/hooks/use-infinite-list";
import { api } from "@/lib/api";
import type {
  ApprovalRequest,
  ApproverPreview,
  Employee,
  LeaveApplication,
  LeaveBalance,
  LeaveType,
} from "@/types";
import { invalidateAppData } from "@/lib/invalidate";

export const LEAVES_KEY = ["leaves"] as const;

export interface LeaveInput {
  type: LeaveType;
  startDate: string;
  endDate: string;
  reason: string;
}

export interface LeaveDecision {
  id: string;
  status: "APPROVED" | "REJECTED";
  note?: string;
}

export interface CancellationInput {
  id: string;
  reason?: string;
}

export function useLeaveList(search: string, waitingDays = 0) {
  const term = search.trim();

  return useInfiniteList<LeaveApplication, { employee?: Employee }>({
    queryKey: LEAVES_KEY,
    path: "/leave",
    params: {
      ...(term ? { search: term } : {}),
      ...(waitingDays > 0 ? { waitingDays } : {}),
    },
  });
}

export function useCreateLeave() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: LeaveInput) => {
      await api.post("/leave", input);
    },
    onSuccess: () => invalidateAppData(queryClient),
  });
}

export function useDecideLeave() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, status, note }: LeaveDecision) => {
      await api.patch(`/leave/${id}`, note ? { status, note } : { status });
    },
    onSuccess: () => invalidateAppData(queryClient),
  });
}

export function useWithdrawLeave() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, reason }: CancellationInput) => {
      await api.post(`/leave/${id}/withdraw`, reason ? { reason } : {});
    },
    onSuccess: () => invalidateAppData(queryClient),
  });
}

export function useRequestCancellation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, reason }: CancellationInput) => {
      await api.post(`/leave/${id}/cancellation`, reason ? { reason } : {});
    },
    onSuccess: () => invalidateAppData(queryClient),
  });
}

export function useDecideCancellation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, status, note }: LeaveDecision) => {
      await api.patch(
        `/leave/${id}/cancellation`,
        note ? { status, note } : { status },
      );
    },
    onSuccess: () => invalidateAppData(queryClient),
  });
}

export function useApprovals(enabled = true) {
  return useInfiniteList<ApprovalRequest, { waiting?: number }>({
    queryKey: ["leave", "approvals"],
    path: "/leave/approvals",
    enabled,
  });
}

export function useLeaveApprovers(enabled = true) {
  return useQuery({
    queryKey: ["leave", "approvers"],
    queryFn: async () => {
      const { data } = await api.get<ApproverPreview>("/leave/approvers");
      return data;
    },
    enabled,
  });
}

export function useLeaveBalance(enabled = true) {
  return useQuery({
    queryKey: ["leave", "balance"],
    queryFn: async () => {
      const { data } = await api.get<LeaveBalance>("/leave/balance");
      return data;
    },
    enabled,
  });
}
