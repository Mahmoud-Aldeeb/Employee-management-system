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

export const DAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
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

export const AUDIT_ACTION_LABELS: Record<AuditAction, string> = {
  EMPLOYEE_CREATED: "Employee created",
  EMPLOYEE_UPDATED: "Employee updated",
  EMPLOYEE_DEACTIVATED: "Employee deactivated",
  EMPLOYEE_PASSWORD_RESET: "Password reset",
  SALARY_UPDATED: "Salary updated",
  LEAVE_APPROVED: "Leave approved",
  LEAVE_REJECTED: "Leave rejected",
  LEAVE_REOPENED: "Leave reopened",
  LEAVE_CANCELLED: "Leave cancelled",
  LEAVE_CANCELLATION_REQUESTED: "Leave cancellation asked",
  LEAVE_CANCELLATION_DECIDED: "Leave cancellation decided",
  CORRECTION_APPROVED: "Correction approved",
  CORRECTION_REJECTED: "Correction rejected",
  DOCUMENT_UPLOADED: "Document uploaded",
  DOCUMENT_DELETED: "Document deleted",
  PAYSLIP_CREATED: "Payslip created",
  PAYROLL_RUN: "Payroll run",
  ADMIN_LOGIN: "Admin sign-in",
  PASSWORD_CHANGED: "Password changed",
  EMPLOYEE_INVITED: "Invitation sent",
  EMPLOYEES_IMPORTED: "Employees imported",
  WORKPLACE_CREATED: "Work location added",
  WORKPLACE_UPDATED: "Work location updated",
  WORKPLACE_DELETED: "Work location removed",
  COMPANY_SETTINGS_UPDATED: "Company settings updated",
  ADMIN_ACCESS_GRANTED: "Admin access given",
  ADMIN_ACCESS_REVOKED: "Admin access removed",
  ADMIN_PERMISSIONS_CHANGED: "Admin permissions changed",
  ADMIN_EMPLOYEE_LINK_CHANGED: "Admin employee link changed",
  HOLIDAY_CREATED: "Holiday added",
  HOLIDAY_UPDATED: "Holiday updated",
  HOLIDAY_DELETED: "Holiday removed",
};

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

export const AUDIT_ACTIONS = Object.keys(AUDIT_ACTION_LABELS) as AuditAction[];

export const AUDIT_FIELD_LABELS: Record<string, string> = {
  firstName: "First name",
  lastName: "Last name",
  email: "Email",
  phone: "Phone",
  position: "Position",
  department: "Department",
  joinDate: "Join date",
  employmentStatus: "Employment status",
  role: "Role",
  permissions: "Permissions",
  account: "Account",
  basicSalary: "Basic salary",
  allowances: "Allowances",
  deductions: "Deductions",
  netSalary: "Net salary",
  month: "Month",
  year: "Year",
  status: "Status",
  name: "Name",
  latitude: "Latitude",
  longitude: "Longitude",
  radiusMeters: "Radius (m)",
  isActive: "Active",
  canCheckInAnywhere: "Can check in anywhere",
  manager: "Manager",
  companyName: "Company name",
  currency: "Currency",
  workdayStart: "Workday starts",
  workdayEnd: "Workday ends",
  lateGraceMinutes: "Late grace (minutes)",
  weekendDays: "Weekend days",
  departments: "Departments",
  date: "Date",
  repeatsYearly: "Repeats every year",
};

