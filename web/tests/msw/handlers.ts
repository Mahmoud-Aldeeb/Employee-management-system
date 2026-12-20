import { http, HttpResponse } from "msw";
import { DEPARTMENTS } from "@/lib/constants";
import type {
  ApproverPreview,
  AttendancePolicy,
  CompanySettings,
  Holiday,
  SessionUser,
} from "@/types";

export const admin: SessionUser = {
  id: "u1",
  email: "admin@test.local",
  role: "ADMIN",
  permissions: ["VIEW_SALARIES", "RUN_PAYROLL", "EDIT_SETTINGS"],
  isOwnerAdmin: true,
  employeeId: null,
};
export const adminWithoutOwnership: SessionUser = {
  id: "u3",
  email: "hr@test.local",
  role: "ADMIN",
  permissions: ["VIEW_SALARIES", "RUN_PAYROLL", "EDIT_SETTINGS"],
  isOwnerAdmin: false,
  employeeId: null,
};
export const employee: SessionUser = {
  id: "u2",
  email: "sara@test.local",
  role: "EMPLOYEE",
  permissions: [],
  isOwnerAdmin: false,
  employeeId: null,
};

export const signedIn = (user: SessionUser) =>
  http.get("/api/auth/session", () => HttpResponse.json({ user }));

export const signedOut = [
  http.get("/api/auth/session", () =>
    HttpResponse.json({ error: "Unauthorized" }, { status: 401 }),
  ),
  http.post("/api/auth/refresh", () =>
    HttpResponse.json({ error: "Unauthorized" }, { status: 401 }),
  ),
];

export const profile = (data: Record<string, unknown>) =>
  http.get("/api/profile", () => HttpResponse.json(data));

export const unreadCount = (count: number) =>
  http.get("/api/notifications/unread-count", () =>
    HttpResponse.json({ count }),
  );

export const demoStatus = (enabled: boolean) =>
  http.get("/api/demo/status", () => HttpResponse.json({ enabled }));

export const companySettings = (overrides: Partial<CompanySettings> = {}) =>
  http.get("/api/company-settings", () =>
    HttpResponse.json({
      companyName: "My Company",
      currency: "EGP",
      workdayStart: "09:00",
      workdayEnd: "17:00",
      lateGraceMinutes: 0,
      weekendDays: [5, 6],
      departments: [...DEPARTMENTS],
      absencePayDays: 0,
      latenessPolicy: "NONE",
      latenessPayDays: 0,
      payrollMonthBasis: "FIXED_DAYS",
      payrollDaysPerMonth: 30,
      leaveAnnualFirstYear: 15,
      leaveAnnualStandard: 21,
      leaveAnnualSenior: 30,
      leaveSeniorAfterYears: 10,
      leaveAnnualWaitingMonths: 6,
      leaveCasualPerYear: 7,
      leaveCasualMaxPerRequest: 2,
      leaveCarryOverEnabled: false,
      leaveCarryOverMaxDays: 5,
      ...overrides,
    }),
  );

export const leaveAllowance = (overrides: Record<string, unknown> = {}) =>
  http.get("/api/leave/allowances/:id", () =>
    HttpResponse.json({
      year: 2026,
      tier: "standard",
      entitlement: 21,
      carriedIn: 0,
      taken: 0,
      pending: 0,
      remaining: 21,
      allowance: null,
      casual: { limit: 7, taken: 0, pending: 0, remaining: 7 },
      sickTaken: 0,
      annualAvailableFrom: "2026-07-01T00:00:00.000Z",
      annualAvailable: true,
      ...overrides,
    }),
  );

export const holidays = (data: Holiday[] = []) =>
  http.get("/api/holidays", () => HttpResponse.json(data));

export const attendancePolicy = (policy: AttendancePolicy) =>
  http.get("/api/attendance/policy", () => HttpResponse.json(policy));

export const leaveApprovers = (preview: ApproverPreview) =>
  http.get("/api/leave/approvers", () => HttpResponse.json(preview));

export const myCorrections = (data: unknown[] = []) =>
  http.get("/api/attendance/corrections", () => HttpResponse.json({ data }));

export const correctionApprovals = (data: unknown[] = []) =>
  http.get("/api/attendance/corrections/approvals", () =>
    HttpResponse.json({ data }),
  );

export const employeeDirectory = (data: unknown[] = []) =>
  http.get("/api/employees/directory", () => HttpResponse.json({ data }));

export const defaultHandlers = [
  // Every screen that reads the session finds an answer, so a component test
  // never leaks a request out of the mock. Without a test signing anyone in it
  // is the answer the API gives a stranger, which is what a component that only
  // reads the session already assumed; a test that needs a user passes
  // signedIn(user).
  ...signedOut,
  companySettings(),
  holidays(),
  employeeDirectory(),
  myCorrections(),
  correctionApprovals(),
  leaveApprovers({ data: [], needsAdmin: true }),
  unreadCount(0),
  demoStatus(false),
  attendancePolicy({ locationRequired: false, workplaces: [] }),
];
