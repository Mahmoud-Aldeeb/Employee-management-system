import { ENGLISH_DISPLAY, type Display } from "@/lib/i18n/display";
import type { MessageKey } from "@/lib/i18n/messages";
import type { AdminPermission, SessionUser } from "@/types";

export const ALL_ADMIN_PERMISSIONS: AdminPermission[] = [
  "VIEW_SALARIES",
  "RUN_PAYROLL",
  "EDIT_SETTINGS",
];

const PERMISSION_KEYS: Record<AdminPermission, MessageKey> = {
  VIEW_SALARIES: "permission.VIEW_SALARIES",
  RUN_PAYROLL: "permission.RUN_PAYROLL",
  EDIT_SETTINGS: "permission.EDIT_SETTINGS",
};

const PERMISSION_HINT_KEYS: Record<AdminPermission, MessageKey> = {
  VIEW_SALARIES: "permissionHint.VIEW_SALARIES",
  RUN_PAYROLL: "permissionHint.RUN_PAYROLL",
  EDIT_SETTINGS: "permissionHint.EDIT_SETTINGS",
};

/** A permission as the settings screen names it. */
export function permissionLabel(
  permission: AdminPermission,
  display: Display = ENGLISH_DISPLAY,
) {
  return display.t(PERMISSION_KEYS[permission]);
}

/** One line on what the permission lets an admin do. */
export function permissionHint(
  permission: AdminPermission,
  display: Display = ENGLISH_DISPLAY,
) {
  return display.t(PERMISSION_HINT_KEYS[permission]);
}

export function hasPermission(
  user: SessionUser | null | undefined,
  permission: AdminPermission,
): boolean {
  if (!user || user.role !== "ADMIN") return false;
  if (user.isOwnerAdmin) return true;
  return user.permissions?.includes(permission) ?? false;
}
