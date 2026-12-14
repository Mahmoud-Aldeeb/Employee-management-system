import { useInfiniteList } from "@/hooks/use-infinite-list";
import type { AuditAction, AuditLogEntry } from "@/types";

export const AUDIT_LOGS_KEY = ["audit-logs"] as const;

export interface AuditFilterValues {
  action: AuditAction | "";
  search: string;
  from: string;
  to: string;
}

export const EMPTY_AUDIT_FILTERS: AuditFilterValues = {
  action: "",
  search: "",
  from: "",
  to: "",
};

function toParams({ action, search, from, to }: AuditFilterValues) {
  const term = search.trim();

  return {
    ...(action ? { action } : {}),
    ...(term ? { search: term } : {}),
    ...(from ? { from } : {}),
    ...(to ? { to } : {}),
  };
}

export function useAuditLogs(filters: AuditFilterValues) {
  return useInfiniteList<AuditLogEntry>({
    queryKey: AUDIT_LOGS_KEY,
    path: "/audit-logs",
    params: toParams(filters),
  });
}
