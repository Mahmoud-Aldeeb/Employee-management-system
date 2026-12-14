import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { saveBlob } from "@/lib/download";
import { invalidateAppData } from "@/lib/invalidate";
import { payrollFileName } from "@/lib/payroll";
import type { PayrollPreview, PayrollRunResult } from "@/types";

export const PAYROLL_KEY = ["payroll"] as const;

export function usePayrollPreview(month: number, year: number, enabled = true) {
  return useQuery({
    queryKey: [...PAYROLL_KEY, month, year],
    queryFn: async () => {
      const { data } = await api.get<PayrollPreview>("/payroll/preview", {
        params: { month, year },
      });
      return data;
    },
    enabled,
    retry: false,
  });
}

export function useRunPayroll() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (period: { month: number; year: number }) => {
      const { data } = await api.post<PayrollRunResult>("/payroll/run", period);
      return data;
    },
    onSuccess: () => invalidateAppData(queryClient),
  });
}

/** The month as one Excel sheet, straight from the server. */
export function useDownloadPayrollSheet() {
  return useMutation({
    mutationFn: async (period: { month: number; year: number }) => {
      const { data } = await api.get<Blob>("/payroll/export", {
        params: period,
        responseType: "blob",
      });
      saveBlob(data, payrollFileName(period.month, period.year));
    },
  });
}
