import { ENGLISH_DISPLAY, type Display } from '@/lib/i18n/display';
import type { MessageKey } from '@/lib/i18n/messages';
import type { AuditAction, LeaveType } from "@/types";

export const DEPARTMENTS = [
  "Engineering",
  "Human Resources",
  "Marketing",
  "Sales",
  "Finance",
  "Operations",
  "IT Support",
  "Customer Success",
  "Product Management",
  "Design",
] as const;

/** Codes the settings form offers, the Egyptian pound first. */
export const CURRENCIES = [
  "EGP",
  "USD",
  "EUR",
  "GBP",
  "SAR",
  "AED",
  "KWD",
  "QAR",
  "JOD",
  "MAD",
] as const;

export const LEAVE_TYPE_LABELS: Record<LeaveType, string> = {
  SICK: "Sick leave",
  CASUAL: "Casual leave",
  ANNUAL: "Annual leave",
};

const LEAVE_TYPE_KEYS: Record<LeaveType, MessageKey> = {
  SICK: "leaveType.SICK",
  CASUAL: "leaveType.CASUAL",
  ANNUAL: "leaveType.ANNUAL",
};

/** The leave type in the language of the screen. */
export function leaveTypeLabel(type: LeaveType, display: Display = ENGLISH_DISPLAY) {
  return display.t(LEAVE_TYPE_KEYS[type]);
}

const LEAVE_TYPE_CODE_KEYS: Record<LeaveType, MessageKey> = {
  SICK: "leaveType.code.SICK",
  CASUAL: "leaveType.code.CASUAL",
  ANNUAL: "leaveType.code.ANNUAL",
};

/**
 * The type inside a sentence that already says "leave": English keeps the
 * server's own code there, Arabic reads the adjective.
 */
export function leaveTypeCode(type: LeaveType, display: Display = ENGLISH_DISPLAY) {
  return display.t(LEAVE_TYPE_CODE_KEYS[type]);
}

export type AuditTone = "success" | "warning" | "danger" | "info" | "neutral";

const AUDIT_ACTION_KEYS: Record<AuditAction, MessageKey> = {
  ADMIN_ACCESS_GRANTED: 'audit.action.ADMIN_ACCESS_GRANTED',
  ADMIN_ACCESS_REVOKED: 'audit.action.ADMIN_ACCESS_REVOKED',
  ADMIN_EMPLOYEE_LINK_CHANGED: 'audit.action.ADMIN_EMPLOYEE_LINK_CHANGED',
  ADMIN_LOGIN: 'audit.action.ADMIN_LOGIN',
  ADMIN_PERMISSIONS_CHANGED: 'audit.action.ADMIN_PERMISSIONS_CHANGED',
  COMPANY_SETTINGS_UPDATED: 'audit.action.COMPANY_SETTINGS_UPDATED',
  CORRECTION_APPROVED: 'audit.action.CORRECTION_APPROVED',
  CORRECTION_REJECTED: 'audit.action.CORRECTION_REJECTED',
  DOCUMENT_DELETED: 'audit.action.DOCUMENT_DELETED',
  DOCUMENT_UPLOADED: 'audit.action.DOCUMENT_UPLOADED',
  EMPLOYEES_IMPORTED: 'audit.action.EMPLOYEES_IMPORTED',
  EMPLOYEE_CREATED: 'audit.action.EMPLOYEE_CREATED',
  EMPLOYEE_DEACTIVATED: 'audit.action.EMPLOYEE_DEACTIVATED',
  EMPLOYEE_INVITED: 'audit.action.EMPLOYEE_INVITED',
  EMPLOYEE_PASSWORD_RESET: 'audit.action.EMPLOYEE_PASSWORD_RESET',
  EMPLOYEE_UPDATED: 'audit.action.EMPLOYEE_UPDATED',
  HOLIDAY_CREATED: 'audit.action.HOLIDAY_CREATED',
  HOLIDAY_DELETED: 'audit.action.HOLIDAY_DELETED',
  HOLIDAY_UPDATED: 'audit.action.HOLIDAY_UPDATED',
  LEAVE_ALLOWANCE_CLEARED: 'audit.action.LEAVE_ALLOWANCE_CLEARED',
  LEAVE_ALLOWANCE_SET: 'audit.action.LEAVE_ALLOWANCE_SET',
  LEAVE_APPROVED: 'audit.action.LEAVE_APPROVED',
  LEAVE_CANCELLATION_DECIDED: 'audit.action.LEAVE_CANCELLATION_DECIDED',
  LEAVE_CANCELLATION_REQUESTED: 'audit.action.LEAVE_CANCELLATION_REQUESTED',
  LEAVE_CANCELLED: 'audit.action.LEAVE_CANCELLED',
  LEAVE_REJECTED: 'audit.action.LEAVE_REJECTED',
  LEAVE_REOPENED: 'audit.action.LEAVE_REOPENED',
  PASSWORD_CHANGED: 'audit.action.PASSWORD_CHANGED',
  PAYROLL_RUN: 'audit.action.PAYROLL_RUN',
  PAYSLIP_CREATED: 'audit.action.PAYSLIP_CREATED',
  SALARY_UPDATED: 'audit.action.SALARY_UPDATED',
  WORKPLACE_CREATED: 'audit.action.WORKPLACE_CREATED',
  WORKPLACE_DELETED: 'audit.action.WORKPLACE_DELETED',
  WORKPLACE_UPDATED: 'audit.action.WORKPLACE_UPDATED',
};

/** The action in the language of the screen. */
export function auditActionLabel(
  action: AuditAction,
  display: Display = ENGLISH_DISPLAY,
) {
  return display.t(AUDIT_ACTION_KEYS[action]);
}

export const AUDIT_ACTION_TONES: Record<AuditAction, AuditTone> = {
  EMPLOYEE_CREATED: "success",
  EMPLOYEE_UPDATED: "info",
  EMPLOYEE_DEACTIVATED: "danger",
  EMPLOYEE_PASSWORD_RESET: "warning",
  SALARY_UPDATED: "info",
  LEAVE_APPROVED: "success",
  LEAVE_REJECTED: "danger",
  LEAVE_REOPENED: "warning",
  LEAVE_CANCELLED: "neutral",
  LEAVE_CANCELLATION_REQUESTED: "info",
  LEAVE_CANCELLATION_DECIDED: "info",
  LEAVE_ALLOWANCE_SET: "warning",
  LEAVE_ALLOWANCE_CLEARED: "neutral",
  CORRECTION_APPROVED: "success",
  CORRECTION_REJECTED: "danger",
  DOCUMENT_UPLOADED: "success",
  DOCUMENT_DELETED: "danger",
  PAYSLIP_CREATED: "info",
  PAYROLL_RUN: "success",
  ADMIN_LOGIN: "neutral",
  PASSWORD_CHANGED: "warning",
  EMPLOYEE_INVITED: "info",
  EMPLOYEES_IMPORTED: "success",
  WORKPLACE_CREATED: "success",
  WORKPLACE_UPDATED: "info",
  WORKPLACE_DELETED: "danger",
  COMPANY_SETTINGS_UPDATED: "info",
  ADMIN_ACCESS_GRANTED: "success",
  ADMIN_ACCESS_REVOKED: "warning",
  ADMIN_PERMISSIONS_CHANGED: "info",
  ADMIN_EMPLOYEE_LINK_CHANGED: "info",
  HOLIDAY_CREATED: "success",
  HOLIDAY_UPDATED: "info",
  HOLIDAY_DELETED: "danger",
};

export const AUDIT_ACTIONS = Object.keys(AUDIT_ACTION_KEYS) as AuditAction[];

const AUDIT_FIELD_KEYS: Record<string, MessageKey> = {
  firstName: 'audit.field.firstName',
  lastName: 'audit.field.lastName',
  email: 'audit.field.email',
  phone: 'audit.field.phone',
  position: 'audit.field.position',
  department: 'audit.field.department',
  joinDate: 'audit.field.joinDate',
  employmentStatus: 'audit.field.employmentStatus',
  role: 'audit.field.role',
  permissions: 'audit.field.permissions',
  account: 'audit.field.account',
  basicSalary: 'audit.field.basicSalary',
  allowances: 'audit.field.allowances',
  deductions: 'audit.field.deductions',
  netSalary: 'audit.field.netSalary',
  month: 'audit.field.month',
  year: 'audit.field.year',
  status: 'audit.field.status',
  name: 'audit.field.name',
  latitude: 'audit.field.latitude',
  longitude: 'audit.field.longitude',
  radiusMeters: 'audit.field.radiusMeters',
  isActive: 'audit.field.isActive',
  canCheckInAnywhere: 'audit.field.canCheckInAnywhere',
  manager: 'audit.field.manager',
  companyName: 'audit.field.companyName',
  currency: 'audit.field.currency',
  workdayStart: 'audit.field.workdayStart',
  workdayEnd: 'audit.field.workdayEnd',
  lateGraceMinutes: 'audit.field.lateGraceMinutes',
  weekendDays: 'audit.field.weekendDays',
  departments: 'audit.field.departments',
  date: 'audit.field.date',
  repeatsYearly: 'audit.field.repeatsYearly',
};

/** A changed field as the screen names it, or its raw name when it has no name. */
export function auditFieldLabel(
  field: string,
  display: Display = ENGLISH_DISPLAY,
) {
  const key = AUDIT_FIELD_KEYS[field];
  return key ? display.t(key) : field;
}
