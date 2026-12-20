export type Role = "ADMIN" | "EMPLOYEE";
export type PortalRole = "admin" | "employee";
export type EmploymentStatus = "ACTIVE" | "INACTIVE";
export type AttendanceStatus = "PRESENT" | "ABSENT" | "LATE";
export type ClockDirection = "CHECK_IN" | "CHECK_OUT";
export type DayType =
  | "Full Day"
  | "Three Quarter Day"
  | "Half Day"
  | "Short Day";
export type LeaveType = "SICK" | "CASUAL" | "ANNUAL";
export type LeaveStatus = "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";

export type InviteStatus = "NOT_REQUIRED" | "QUEUED" | "FAILED";

export type AdminPermission =
  | "VIEW_SALARIES"
  | "RUN_PAYROLL"
  | "EDIT_SETTINGS";

export interface SessionUser {
  id: string;
  email: string;
  role: Role;
  permissions: AdminPermission[];
  isOwnerAdmin: boolean;
  employeeId: string | null;
}

export type LatenessPolicy = "NONE" | "PER_LATE_DAY" | "PRORATED";

/** How a payroll run counts the days of a month. */
export type PayrollMonthBasis = "FIXED_DAYS" | "WORKING_DAYS";

export interface CompanySettings {
  companyName: string;
  /** The ISO 4217 code every amount is written in. */
  currency: string;
  workdayStart: string;
  workdayEnd: string;
  lateGraceMinutes: number;
  weekendDays: number[];
  departments: string[];
  /** Days of pay one absent day costs in a payroll run. */
  absencePayDays: number;
  latenessPolicy: LatenessPolicy;
  /** Days of pay one late day costs, for the per late day policy. */
  latenessPayDays: number;
  /** How a payroll run counts the days of a month. */
  payrollMonthBasis: PayrollMonthBasis;
  /** The days a monthly salary is divided by, when a month is a fixed count. */
  payrollDaysPerMonth: number;
  /** Annual leave days in the employee's first year of service. */
  leaveAnnualFirstYear: number;
  /** Annual leave days a year once the first year is done. */
  leaveAnnualStandard: number;
  /** Annual leave days a year once the long-service threshold is reached. */
  leaveAnnualSenior: number;
  /** Years of service after which the long-service entitlement applies. */
  leaveSeniorAfterYears: number;
  /** Months of service before annual leave may be taken at all. */
  leaveAnnualWaitingMonths: number;
  /** Casual leave days an employee may take in a year. */
  leaveCasualPerYear: number;
  leaveCarryOverEnabled: boolean;
  leaveCarryOverMaxDays: number;
  /** Casual leave days one request may cover. */
  leaveCasualMaxPerRequest: number;
}

export type CompanySettingsInput = CompanySettings;

export interface Holiday {
  id: string;
  name: string;
  /** `YYYY-MM-DD`, so the browser never shifts the day. */
  date: string;
  repeatsYearly: boolean;
}

export type HolidayInput = Omit<Holiday, "id">;

export interface AdminAccount {
  id: string;
  email: string;
  isOwnerAdmin: boolean;
  permissions: AdminPermission[];
  employee: { id: string; name: string; position: string } | null;
}

/** Whether a salary line adds to the pay or takes from it. */
export type SalaryComponentKind = "EARNING" | "DEDUCTION";

/** How a salary line's value is read: an amount, or a share of the basic salary. */
export type SalaryComponentBasis = "FIXED" | "PERCENT_OF_BASIC";

/** One named line of a salary, as it is stored. */
export interface SalaryComponent {
  name: string;
  kind: SalaryComponentKind;
  basis: SalaryComponentBasis;
  /** An amount in the company currency, or a percentage of the basic salary. */
  value: number;
}

/** The same line with the money it comes to on one basic salary. */
export interface ResolvedSalaryComponent extends SalaryComponent {
  amount: number;
  /** The working, for the payslip: `11% of basic`, or empty for an amount. */
  detail: string;
}

export interface Employee {
  _id: string;
  id?: string;
  userId?: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  position: string;
  /** EMP-001, the number the company knows the employee by. */
  staffNumber?: string;
  department?: string;
  basicSalary: number;
  /** The salary's named lines, when the list was allowed to show them. */
  components?: ResolvedSalaryComponent[];
  /** What the earning lines add up to. */
  allowances: number;
  /** What the deduction lines add up to. */
  deductions: number;
  employmentStatus: EmploymentStatus;
  joinDate: string;
  isDeleted: boolean;
  bio: string;
  canCheckInAnywhere?: boolean;
  managerId?: string | null;
  managerName?: string | null;
  user?: { email: string; role: Role; invitedAt?: string | null } | null;
}

export type Profile = Pick<Employee, "firstName" | "lastName" | "email"> &
  Partial<Employee>;

export interface AttendanceRecord {
  _id: string;
  employeeId: string;
  date: string;
  checkIn: string | null;
  checkOut: string | null;
  status: AttendanceStatus;
  workingHours: number | null;
  dayType: DayType | null;
  checkInLocation?: LocationProof | null;
  checkOutLocation?: LocationProof | null;
  locationFlag?: LocationFlag | null;
  autoClosed?: boolean;
  corrected?: boolean;
}

export interface ApprovalStep {
  level: number;
  approverName: string;
  approverPosition: string;
  status: LeaveStatus;
  decidedAt: string | null;
  note: string | null;
  auto: boolean;
}

export interface LeaveCancellation {
  status: LeaveStatus;
  requestedAt: string;
  reason: string;
  /** The employee took back a request nobody had decided yet. */
  withdrawn: boolean;
  approvals: ApprovalStep[];
  decidedAt: string | null;
}

export interface LeaveApplication {
  _id: string;
  id?: string;
  employeeId: string;
  type: LeaveType;
  startDate: string;
  endDate: string;
  reason: string;
  status: LeaveStatus;
  employee?: Employee | null;
  createdAt: string;
  days?: number;
  approvals?: ApprovalStep[];
  cancelledAt?: string | null;
  cancellation?: LeaveCancellation | null;
  canWithdraw?: boolean;
  canRequestCancellation?: boolean;
  canDecideCancellation?: boolean;
}

export interface ApprovalRequest {
  id: string;
  type: LeaveType;
  startDate: string;
  endDate: string;
  reason: string;
  status: LeaveStatus;
  createdAt: string;
  days: number;
  approvals: ApprovalStep[];
  employee: {
    id: string;
    name: string;
    department: string | null;
    position: string;
  } | null;
  waitingForMe: boolean;
  cancellation?: LeaveCancellation | null;
  waitingForCancellation?: boolean;
}

export type ApprovalsPage = CursorPage<ApprovalRequest> & {
  waiting?: number;
};

export type CorrectionType =
  | "MISSING_CHECK_OUT"
  | "MISSING_CHECK_IN"
  | "WRONG_TIME"
  | "LOCATION_FAILED";

export interface AttendanceSnapshot {
  checkIn: string | null;
  checkOut: string | null;
  status: AttendanceStatus;
  workingHours: number | null;
  dayType: DayType | null;
  autoClosed: boolean;
}

export interface AttendanceCorrection {
  id: string;
  type: CorrectionType;
  date: string;
  reason: string;
  evidenceUrl: string | null;
  /** The file the employee attached, when they attached one. */
  evidence?: {
    name: string;
    mimeType: string;
    sizeBytes: number;
    downloadUrl: string;
  } | null;
  proposedCheckIn: string | null;
  proposedCheckOut: string | null;
  status: LeaveStatus;
  createdAt: string;
  approvals: ApprovalStep[];
  previous: AttendanceSnapshot | null;
  applied: AttendanceSnapshot | null;
}

export interface CorrectionRequester {
  id: string;
  name: string;
  department: string | null;
  position: string;
}

export interface CorrectionApproval extends AttendanceCorrection {
  employee: CorrectionRequester | null;
  waitingForMe: boolean;
}

export interface CorrectionOverview extends AttendanceCorrection {
  employee: CorrectionRequester | null;
}

export interface CorrectionInput {
  type: CorrectionType;
  date: string;
  checkIn?: string;
  checkOut?: string;
  reason: string;
  evidenceUrl?: string;
  /** A PDF or picture that backs the request up, sent as the form's file. */
  file?: File;
}

export interface LeaveApprover {
  name: string;
  position: string;
}

export interface ApproverPreview {
  data: LeaveApprover[];
  /** Nobody sits above the employee, so an admin reviews the request. */
  needsAdmin: boolean;
}

/** One reason on a payslip, with the amount it took off. */
export interface PayslipDeductionLine {
  label: string;
  detail: string;
  amount: number;
}

export interface Payslip {
  _id: string;
  id?: string;
  /** The number the payslip was issued with. */
  staffNumber?: string;
  employeeId: string;
  month: number;
  year: number;
  basicSalary: number;
  /** The basic for the days of the month a partial month pays for. */
  paidBasicSalary?: number;
  paidDays?: number | null;
  basisDays?: number | null;
  allowances: number;
  /** Every deduction, the reasons below included. */
  deductions: number;
  netSalary: number;
  absenceDeduction?: number;
  latenessDeduction?: number;
  absentDays?: number;
  lateDays?: number;
  lateMinutes?: number;
  /** The earning side of the pay, one named line per component. */
  earningLines?: PayslipDeductionLine[];
  deductionLines?: PayslipDeductionLine[];
  source?: string;
  employee?: Employee | null;
  createdAt: string;
}

export type PayrollLineStatus = "ready" | "issued" | "skipped";

/** One employee's row in a payroll preview. */
export type SystemStatusLevel = "ok" | "warning" | "problem" | "unknown";

/** One line of the owner's status panel. */
export interface SystemStatusRow {
  key: string;
  level: SystemStatusLevel;
  /** What the row says, so the page writes the sentence in its own language. */
  code: 'unconfigured' | 'never' | 'failed' | 'late' | 'ok' | 'up' | 'down';
  values: Record<string, string | number>;
  ranAt: string | null;
}

export interface SystemStatusReport {
  email: SystemStatusRow;
  jobs: SystemStatusRow[];
  database: SystemStatusRow;
  storage: SystemStatusRow;
  app: {
    version: string;
    commit: string;
    environment: string;
    demoMode: boolean;
    uptimeSeconds: number;
  };
  checkedAt: string;
}

export interface PayrollLine {
  employeeId: string;
  staffNumber: string;
  firstName: string;
  lastName: string;
  position: string;
  department: string | null;
  status: PayrollLineStatus;
  skipReason: string | null;
  payslipId: string | null;
  basicSalary: number;
  earnings: number;
  allowances: number;
  salaryDeductions: number;
  absentDays: number;
  lateDays: number;
  lateMinutes: number;
  absenceDeduction: number;
  latenessDeduction: number;
  deductions: number;
  netSalary: number;
  earningLines: PayslipDeductionLine[];
  deductionLines: PayslipDeductionLine[];
}

export interface PayrollRules {
  absencePayDays: number;
  latenessPolicy: LatenessPolicy;
  latenessPayDays: number;
  payrollDaysPerMonth: number;
  workdayMinutes: number;
  lateAfterMinutes: number;
}

export interface PayrollTotals {
  employees: number;
  ready: number;
  issued: number;
  skipped: number;
  deductions: number;
  netSalary: number;
}

export interface PayrollPreview {
  month: number;
  year: number;
  /** `11/2026`. */
  period: string;
  /** `November 2026`. */
  name: string;
  companyName: string;
  rules: PayrollRules;
  lines: PayrollLine[];
  totals: PayrollTotals;
}

export interface PayrollRunResult {
  success: boolean;
  period: string;
  name: string;
  created: number;
  alreadyIssued: number;
  skipped: number;
}

export interface PendingLeaveItem {
  id: string;
  type: LeaveType;
  startDate: string;
  endDate: string;
  reason: string;
  employeeName: string;
  department: string | null;
  days: number;
  awaiting: string | null;
}

export interface WhosOutItem {
  id: string;
  employeeName: string;
  type: LeaveType;
  startDate: string;
  endDate: string;
}

export interface AttendanceTrendDay {
  date: string;
  checkedIn: number;
  late: number;
}

export interface DepartmentCount {
  department: string;
  count: number;
}

export interface AdminDashboardData {
  role: "ADMIN";
  totalEmployees: number;
  totalDepartments: number;
  newHiresThisMonth: number;
  todayAttendance: number;
  absentToday: number;
  lateToday: number;
  attendanceRate: number;
  pendingLeaves: number;
  monthlyPayroll: number | null;
  attendanceTrend: AttendanceTrendDay[];
  departments: DepartmentCount[];
  pendingRequests: PendingLeaveItem[];
  whosOut: WhosOutItem[];
}

export interface UpcomingLeave {
  type: LeaveType;
  startDate: string;
  endDate: string;
}

export interface EmployeeDashboardData {
  role: "EMPLOYEE";
  employee: EmployeeSummary;
  salary: SalarySummary;
  latestPayslip: Payslip | null;
  currentMonthAttendance: number;
  absentThisMonth: number;
  lateThisMonth: number;
  pendingLeaves: number;
  todayRecord: AttendanceRecord | null;
  leaveBalance: LeaveBalance;
  upcomingLeave: UpcomingLeave | null;
}

export type DashboardData = AdminDashboardData | EmployeeDashboardData;

export interface AttendanceResponse {
  data: AttendanceRecord[];
  employee: { isDeleted: boolean };
}

export interface CursorPage<T> {
  data: T[];
  nextCursor: string | null;
  total?: number;
}

export interface DirectoryEntry {
  id: string;
  firstName: string;
  lastName: string;
  position: string;
  department: string | null;
  managerId: string | null;
  employmentStatus: EmploymentStatus;
  isDeleted: boolean;
  role: Role | null;
}

export type LeavesPage = CursorPage<LeaveApplication> & {
  employee?: Employee;
};

export interface AnalyticsData {
  monthlyAttendance: {
    date: string;
    count: number;
    avgWorkingHours: number;
    lateCount: number;
  }[];
  leaveStats: Record<LeaveStatus, number>;
  weeklyHours: { week: string; avgHours: number; days: number }[];
  departmentAttendance: { department: string; count: number }[];
  leaveTypeBreakdown: { type: string; count: number }[];
  summary: {
    totalActiveEmployees: number;
    todayAttendanceCount: number;
    attendanceRate: number;
  };
}

export interface SalarySummary {
  basicSalary: number;
  /** The salary's named lines, each with the money it comes to. */
  components: ResolvedSalaryComponent[];
  /** What the earning lines add up to. */
  earnings: number;
  /** The same figure under the name the older screens read. */
  allowances: number;
  /** What the deduction lines add up to, before absence or lateness. */
  deductions: number;
  netSalary: number;
  updatedAt: string | null;
}

export type EmployeeSummary = Omit<
  Employee,
  "basicSalary" | "allowances" | "deductions"
>;

export type LeaveTier = "first-year" | "standard" | "senior";

export interface LeaveBalance {
  year: number;
  tier: LeaveTier | null;
  entitlement: number;
  carriedIn: number;
  taken: number;
  pending: number;
  remaining: number;
  allowance: {
    days: number;
    reason: string;
    setBy: string;
    setAt: string;
  } | null;
  casual: { limit: number; taken: number; pending: number; remaining: number };
  sickTaken: number;
  annualAvailableFrom: string;
  annualAvailable: boolean;
}

export interface TeamCalendarEntry {
  leaveId: string;
  employeeId: string;
  employeeName: string;
  department: string | null;
  status: LeaveStatus;
  type: LeaveType | null;
  isMine: boolean;
  cancellationPending: boolean;
}

export interface TeamCalendarDay {
  date: string;
  isWeekend: boolean;
  isHoliday: boolean;
  isToday: boolean;
  entries: TeamCalendarEntry[];
}

export interface TeamCalendar {
  month: string;
  previousMonth: string;
  nextMonth: string;
  days: TeamCalendarDay[];
  summary: { employeesOut: number; outToday: number; pendingLeaves: number };
}

export type AuditAction =
  | "EMPLOYEE_CREATED"
  | "EMPLOYEE_UPDATED"
  | "EMPLOYEE_DEACTIVATED"
  | "EMPLOYEE_PASSWORD_RESET"
  | "EMPLOYEE_INVITED"
  | "EMPLOYEES_IMPORTED"
  | "SALARY_UPDATED"
  | "LEAVE_APPROVED"
  | "LEAVE_REJECTED"
  | "LEAVE_REOPENED"
  | "LEAVE_CANCELLED"
  | "LEAVE_CANCELLATION_REQUESTED"
  | "LEAVE_CANCELLATION_DECIDED"
  | "LEAVE_ALLOWANCE_SET"
  | "LEAVE_ALLOWANCE_CLEARED"
  | "CORRECTION_APPROVED"
  | "CORRECTION_REJECTED"
  | "DOCUMENT_UPLOADED"
  | "DOCUMENT_DELETED"
  | "PAYSLIP_CREATED"
  | "PAYROLL_RUN"
  | "ADMIN_LOGIN"
  | "PASSWORD_CHANGED"
  | "WORKPLACE_CREATED"
  | "WORKPLACE_UPDATED"
  | "WORKPLACE_DELETED"
  | "COMPANY_SETTINGS_UPDATED"
  | "ADMIN_ACCESS_GRANTED"
  | "ADMIN_ACCESS_REVOKED"
  | "ADMIN_PERMISSIONS_CHANGED"
  | "ADMIN_EMPLOYEE_LINK_CHANGED"
  | "HOLIDAY_CREATED"
  | "HOLIDAY_UPDATED"
  | "HOLIDAY_DELETED";

export interface AuditChange {
  field: string;
  from: unknown;
  to: unknown;
}

export interface AuditLogEntry {
  id: string;
  action: AuditAction;
  actorId: string;
  actorEmail: string;
  targetId: string | null;
  targetLabel: string;
  changes: AuditChange[];
  createdAt: string;
}

export type AuditLogPage = CursorPage<AuditLogEntry>;

export type NotificationType =
  | "LEAVE_REQUESTED"
  | "LEAVE_DECIDED"
  | "LEAVE_REMINDER"
  | "LEAVE_WITHDRAWN"
  | "LEAVE_CANCELLATION_REQUESTED"
  | "LEAVE_CANCELLATION_DECIDED"
  | "PAYSLIP_ISSUED"
  | "ATTENDANCE_REMINDER"
  | "AUTO_CHECK_OUT"
  | "CORRECTION_REQUESTED"
  | "CORRECTION_DECIDED";

export interface NotificationEntry {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  link: string;
  readAt: string | null;
  createdAt: string;
}

export type NotificationPage = CursorPage<NotificationEntry> & {
  unreadCount: number;
};

export type LocationStatus = "INSIDE" | "OUTSIDE" | "UNVERIFIED";

export type LocationFlag =
  | "IMPOSSIBLE_JUMP"
  | "SUSPICIOUS_ACCURACY"
  | "FUTURE_TIMESTAMP";

export interface LocationProof {
  status: LocationStatus;
  workplaceName: string | null;
  distanceMeters: number | null;
  accuracyMeters: number | null;
  latitude?: number | null;
  longitude?: number | null;
}

export interface AttendancePolicy {
  locationRequired: boolean;
  workplaces: { name: string; radiusMeters: number }[];
}

export interface Workplace {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  radiusMeters: number;
  isActive: boolean;
}

export type DocumentType = "CONTRACT" | "ID" | "CERTIFICATE" | "OTHER";

export interface EmployeeDocument {
  id: string;
  employeeId: string;
  type: DocumentType;
  title: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
  downloadUrl: string;
  /** True when the signed-in account uploaded this file itself. */
  uploadedByMe?: boolean;
}


/** One row of an import sheet, as the preview reports it. */
export interface EmployeeImportRow {
  rowNumber: number;
  values: {
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
    position: string;
    department: string;
    joinDate: string;
    basicSalary: number;
    managerEmail: string;
  };
  errors: string[];
}

/** What importing a sheet would do, before anything is written. */
export interface EmployeeImportPreview {
  batchId: string;
  fileName: string;
  canInvite: boolean;
  rows: EmployeeImportRow[];
  summary: { rows: number; ready: number; blocked: number };
  ignoredColumns: string[];
}

/** What importing the previewed sheet did. */
export interface EmployeeImportResult {
  batchId: string;
  status: "COMMITTED";
  created: number;
  invitations: { queued: number; failed: number };
  employees: {
    rowNumber: number;
    employeeId: string;
    email: string;
    invite: InviteStatus;
  }[];
  alreadyCommitted: boolean;
}
