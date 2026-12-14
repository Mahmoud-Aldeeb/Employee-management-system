import type { AdminPermission, SessionUser } from "@/types";

export const ALL_ADMIN_PERMISSIONS: AdminPermission[] = [
  "VIEW_SALARIES",
  "RUN_PAYROLL",
  "EDIT_SETTINGS",
];

export const PERMISSION_LABELS: Record<AdminPermission, string> = {
  VIEW_SALARIES: "View salaries",
  RUN_PAYROLL: "Run payroll",
  EDIT_SETTINGS: "Edit company settings",
};

export const PERMISSION_HINTS: Record<AdminPermission, string> = {
  VIEW_SALARIES: "See salaries, payslips and the payroll total.",
  RUN_PAYROLL: "Generate monthly payslips.",
  EDIT_SETTINGS: "Add and change work locations.",
};

export function hasPermission(
  user: SessionUser | null | undefined,
  permission: AdminPermission,
): boolean {
  if (!user || user.role !== "ADMIN") return false;
  if (user.isOwnerAdmin) return true;
  return user.permissions?.includes(permission) ?? false;
}
