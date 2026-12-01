import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type {
  ApprovalsResponse,
  ApproverPreview,
  LeaveBalance,
  LeaveType,
  LeavesResponse,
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

export function useLeaves() {
  return useQuery({
    queryKey: LEAVES_KEY,
    queryFn: async () => {
      const { data } = await api.get<LeavesResponse>("/leave");
      return data;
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

export function useApprovals(enabled = true) {
  return useQuery({
    queryKey: ["leave", "approvals"],
    queryFn: async () => {
      const { data } = await api.get<ApprovalsResponse>("/leave/approvals");
      return data;
    },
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
