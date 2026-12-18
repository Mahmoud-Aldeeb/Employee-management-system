import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useInfiniteList } from "@/hooks/use-infinite-list";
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
  return useInfiniteList<AttendanceCorrection>({
    queryKey: [...CORRECTIONS_KEY, "mine"],
    path: "/attendance/corrections",
    enabled,
  });
}

export function useCorrectionApprovals(enabled = true) {
  return useInfiniteList<CorrectionApproval, { waiting?: number }>({
    queryKey: [...CORRECTIONS_KEY, "approvals"],
    path: "/attendance/corrections/approvals",
    enabled,
  });
}

export interface CorrectionFilters {
  status: LeaveStatus | "";
  search: string;
  waitingDays?: number;
}

export function useAllCorrections({
  status,
  search,
  waitingDays = 0,
}: CorrectionFilters) {
  const term = search.trim();

  return useInfiniteList<CorrectionOverview>({
    queryKey: [...CORRECTIONS_KEY, "all"],
    path: "/attendance/corrections/all",
    params: {
      ...(status ? { status } : {}),
      ...(term ? { search: term } : {}),
      ...(waitingDays > 0 ? { waitingDays } : {}),
    },
  });
}

/** The request as a form, when the employee attached a file to it. */
function correctionForm(
  input: Omit<CorrectionInput, "file">,
  file: File,
) {
  const form = new FormData();
  for (const [key, value] of Object.entries(input)) {
    if (value !== undefined && value !== "") form.append(key, String(value));
  }
  form.append("file", file);
  return form;
}

export function useCreateCorrection() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ file, ...input }: CorrectionInput) => {
      const body = file ? correctionForm(input, file) : input;
      const { data } = await api.post<{ data: { status: LeaveStatus } }>(
        "/attendance/corrections",
        body,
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
