import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { LeaveBalance } from "@/types";

export const LEAVE_ALLOWANCE_KEY = ["leave-allowance"] as const;

async function readBalance(employeeId: string, year?: number) {
  const { data } = await api.get<LeaveBalance>(
    `/leave/allowances/${employeeId}`,
    { params: year ? { year } : undefined },
  );
  return data;
}

export function useEmployeeLeaveBalance(employeeId: string | null) {
  return useQuery({
    queryKey: [...LEAVE_ALLOWANCE_KEY, employeeId],
    queryFn: () => readBalance(employeeId as string),
    enabled: employeeId !== null,
  });
}

export interface SetAllowanceInput {
  employeeId: string;
  days: number;
  reason: string;
}

export function useSetLeaveAllowance() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ employeeId, days, reason }: SetAllowanceInput) => {
      const { data } = await api.put<LeaveBalance>(
        `/leave/allowances/${employeeId}`,
        { days, reason },
      );
      return data;
    },
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: LEAVE_ALLOWANCE_KEY }),
  });
}

export function useClearLeaveAllowance() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (employeeId: string) => {
      const { data } = await api.delete<LeaveBalance>(
        `/leave/allowances/${employeeId}`,
      );
      return data;
    },
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: LEAVE_ALLOWANCE_KEY }),
  });
}
