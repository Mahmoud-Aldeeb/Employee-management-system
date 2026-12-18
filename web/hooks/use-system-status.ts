import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { SystemStatusReport } from "@/types";

export const SYSTEM_STATUS_KEY = ["system-status"] as const;

export function useSystemStatus() {
  return useQuery({
    queryKey: SYSTEM_STATUS_KEY,
    queryFn: async () => {
      const { data } = await api.get<SystemStatusReport>("/system-status");
      return data;
    },
    // The panel answers "is anything broken right now", so it is never stale.
    staleTime: 0,
    refetchOnMount: "always",
  });
}

export function useSendTestEmail() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async () => {
      const { data } = await api.post<{ sent: boolean; error: string | null }>(
        "/system-status/test-email",
      );
      return data;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: SYSTEM_STATUS_KEY }),
  });
}
