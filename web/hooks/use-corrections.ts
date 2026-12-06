import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { invalidateAppData } from "@/lib/invalidate";
import type {
  AttendanceCorrection,
  CorrectionApproval,
  CorrectionInput,
  CorrectionOverview,
  LeaveStatus,
} from "@/types";

export const CORRECTIONS_KEY = ["attendance", "corrections"] as const;

export interface CorrectionDecision {
  id: string;
  status: "APPROVED" | "REJECTED";
  note?: string;
}

export function useMyCorrections(enabled = true) {
  return useQuery({
    queryKey: CORRECTIONS_KEY,
    queryFn: async () => {
      const { data } = await api.get<{ data: AttendanceCorrection[] }>(
        "/attendance/corrections",
      );
      return data;
    },
    enabled,
  });
}

export function useCorrectionApprovals(enabled = true) {
  return useQuery({
    queryKey: [...CORRECTIONS_KEY, "approvals"],
    queryFn: async () => {
      const { data } = await api.get<{ data: CorrectionApproval[] }>(
        "/attendance/corrections/approvals",
      );
      return data;
    },
    enabled,
  });
}

export function useAllCorrections(status: LeaveStatus | "") {
  return useQuery({
    queryKey: [...CORRECTIONS_KEY, "all", { status }],
    queryFn: async () => {
      const { data } = await api.get<{ data: CorrectionOverview[] }>(
        "/attendance/corrections/all",
        { params: status ? { status } : undefined },
      );
      return data;
    },
  });
}

export function useCreateCorrection() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: CorrectionInput) => {
      const { data } = await api.post<{ data: { status: LeaveStatus } }>(
        "/attendance/corrections",
        input,
      );
      return data.data;
    },
    onSuccess: () => invalidateAppData(queryClient),
  });
}

export function useDecideCorrection() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, status, note }: CorrectionDecision) => {
      await api.patch(
        `/attendance/corrections/${id}`,
        note ? { status, note } : { status },
      );
    },
    onSuccess: () => invalidateAppData(queryClient),
  });
}
