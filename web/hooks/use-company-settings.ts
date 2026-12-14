import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { DEPARTMENTS } from "@/lib/constants";
import { invalidateAppData } from "@/lib/invalidate";
import type { CompanySettings, CompanySettingsInput } from "@/types";

export const COMPANY_SETTINGS_KEY = ["company-settings"] as const;

export function useCompanySettings() {
  return useQuery({
    queryKey: COMPANY_SETTINGS_KEY,
    queryFn: async () => {
      const { data } = await api.get<CompanySettings>("/company-settings");
      return data;
    },
  });
}

/** The departments to offer, with the shipped list until the settings load. */
export function useDepartments(): readonly string[] {
  const { data } = useCompanySettings();
  return data?.departments ?? DEPARTMENTS;
}

export function useUpdateCompanySettings() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: CompanySettingsInput) => {
      const { data } = await api.put<{ success: boolean; data: CompanySettings }>(
        "/company-settings",
        input,
      );
      return data.data;
    },
    onSuccess: () => invalidateAppData(queryClient),
  });
}
