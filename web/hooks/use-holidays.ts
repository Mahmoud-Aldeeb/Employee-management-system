import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { invalidateAppData } from "@/lib/invalidate";
import type { Holiday, HolidayInput } from "@/types";

export const HOLIDAYS_KEY = ["holidays"] as const;

export function useHolidays() {
  return useQuery({
    queryKey: HOLIDAYS_KEY,
    queryFn: async () => {
      const { data } = await api.get<Holiday[]>("/holidays");
      return data;
    },
  });
}

export function useCreateHoliday() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: HolidayInput) => {
      const { data } = await api.post<{ success: boolean; data: Holiday }>(
        "/holidays",
        input,
      );
      return data.data;
    },
    onSuccess: () => invalidateAppData(queryClient),
  });
}

export function useUpdateHoliday() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, input }: { id: string; input: HolidayInput }) => {
      const { data } = await api.put<{ success: boolean; data: Holiday }>(
        `/holidays/${id}`,
        input,
      );
      return data.data;
    },
    onSuccess: () => invalidateAppData(queryClient),
  });
}

export function useDeleteHoliday() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      const { data } = await api.delete<{ success: boolean }>(`/holidays/${id}`);
      return data;
    },
    onSuccess: () => invalidateAppData(queryClient),
  });
}
