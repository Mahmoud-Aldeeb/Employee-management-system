import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { invalidateAppData } from "@/lib/invalidate";
import type { AdminAccount, AdminPermission } from "@/types";

export const ADMIN_ACCESS_KEY = ["admin-access"] as const;

export function useAdminAccounts(enabled = true) {
  return useQuery({
    queryKey: ADMIN_ACCESS_KEY,
    queryFn: async () => {
      const { data } = await api.get<{ data: AdminAccount[] }>(
        "/admin-access/admins",
      );
      return data.data;
    },
    enabled,
  });
}

export function useSetAdminPermissions() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      id,
      permissions,
    }: {
      id: string;
      permissions: AdminPermission[];
    }) => {
      await api.patch(`/admin-access/admins/${id}/permissions`, {
        permissions,
      });
    },
    onSuccess: () => invalidateAppData(queryClient),
  });
}

export function useLinkAdminEmployee() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      id,
      employeeId,
    }: {
      id: string;
      employeeId: string | null;
    }) => {
      await api.post(`/admin-access/admins/${id}/employee`, { employeeId });
    },
    onSuccess: () => invalidateAppData(queryClient),
  });
}

export function useRevokeAdminAccess() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id }: { id: string }) => {
      await api.delete(`/admin-access/admins/${id}`);
    },
    onSuccess: () => invalidateAppData(queryClient),
  });
}

export function useGrantAdminAccess() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      employeeId,
      permissions,
    }: {
      employeeId: string;
      permissions: AdminPermission[];
    }) => {
      await api.post("/admin-access/admins", { employeeId, permissions });
    },
    onSuccess: () => invalidateAppData(queryClient),
  });
}
