export enum AdminPermission {
  VIEW_SALARIES = 'VIEW_SALARIES',
  RUN_PAYROLL = 'RUN_PAYROLL',
  EDIT_SETTINGS = 'EDIT_SETTINGS',
}

export const ADMIN_PERMISSIONS: readonly AdminPermission[] = [
  AdminPermission.VIEW_SALARIES,
  AdminPermission.RUN_PAYROLL,
  AdminPermission.EDIT_SETTINGS,
];
