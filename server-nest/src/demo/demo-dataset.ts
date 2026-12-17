import mongoose, { type Types } from 'mongoose';
import { hoursBetween, statusFor } from '../attendance/attendance-rules.js';
import {
  cairoInstant,
  planCorrection,
  type CorrectionInput,
  type DayRecord,
} from '../attendance/corrections/correction-rules.js';
import type { AttendanceCorrection } from '../attendance/schemas/attendance-correction.schema.js';
import type { Attendance } from '../attendance/schemas/attendance.schema.js';
import { AttendanceStatus } from '../common/enums/attendance-status.enum.js';
import { CorrectionType } from '../common/enums/correction-type.enum.js';
import { DayType } from '../common/enums/day-type.enum.js';
import { LeaveStatus } from '../common/enums/leave-status.enum.js';
import { LeaveType } from '../common/enums/leave-type.enum.js';
import { Role } from '../common/enums/role.enum.js';
import type { Employee } from '../employees/schemas/employee.schema.js';
import type { LeaveApplication } from '../leave/schemas/leave-application.schema.js';
import type { Payslip } from '../payslips/schemas/payslip.schema.js';
import type { Salary } from '../salaries/schemas/salary.schema.js';
import { SalaryComponentBasis } from '../common/enums/salary-component-basis.enum.js';
import { SalaryComponentKind } from '../common/enums/salary-component-kind.enum.js';
import {
  resolveComponents,
  roundMoney,
  type SalaryComponent,
} from '../salaries/salary-components.js';
import type { User } from '../users/schemas/user.schema.js';
import { DEMO_ADMIN_EMAIL, DEMO_EMAIL_DOMAIN } from './demo.constants.js';
import { describeValues } from '../audit/audit-diff.js';
import { AuditAction, type AuditChange } from '../audit/audit.types.js';
import type { AuditLog } from '../audit/schemas/audit-log.schema.js';
import { cairoDay, formatCairoDate } from '../common/utils/cairo-time.js';
import { fullName } from '../employees/employee-name.js';
import type { ManagerRef } from '../employees/manager-hierarchy.js';
import { decideApproval, openApprovals } from '../leave/approval-flow.js';
import { formatLeavePeriod } from '../leave/leave-period.js';
import {
  correctionDecidedContent,
  correctionRequestedContent,
  leaveDecisionContent,
  leaveRequestedContent,
  payslipIssuedContent,
} from '../notifications/notification-content.js';
import type { NotificationContent } from '../notifications/notification.types.js';
import type { Notification } from '../notifications/schemas/notification.schema.js';
import type { Workplace } from '../workplaces/schemas/workplace.schema.js';
import { DEFAULT_COMPANY_SETTINGS } from '../company-settings/company-settings.defaults.js';
import type { CompanySettingsValues } from '../company-settings/company-settings.defaults.js';
import { calendarFrom, isHolidayDay } from '../holidays/holidays.rules.js';
import type { Holiday } from '../holidays/schemas/holiday.schema.js';

type WithId<T> = T & { _id: Types.ObjectId };

export interface DemoDataset {
  users: Array<
    WithId<
      Pick<User, 'email' | 'password' | 'role'> & { isOwnerAdmin?: boolean }
    >
  >;
  employees: Array<
    WithId<
      Pick<
        Employee,
        | 'userId'
        | 'firstName'
        | 'lastName'
        | 'email'
        | 'phone'
        | 'position'
        | 'department'
        | 'joinDate'
        | 'bio'
        | 'managerId'
      >
    >
  >;
  salaries: Array<
    Pick<Salary, 'employeeId' | 'basicSalary' | 'components'>
  >;
  attendance: Array<
    Pick<
      Attendance,
      | 'employeeId'
      | 'date'
      | 'checkIn'
      | 'checkOut'
      | 'status'
      | 'workingHours'
      | 'dayType'
    > &
      Partial<Pick<Attendance, 'autoClosed' | 'corrected'>>
  >;
  corrections: Array<
    Pick<
      AttendanceCorrection,
      | 'employeeId'
      | 'date'
      | 'type'
      | 'reason'
      | 'evidenceUrl'
      | 'proposedCheckIn'
      | 'proposedCheckOut'
      | 'status'
      | 'approvals'
      | 'currentApproverId'
      | 'previous'
      | 'applied'
    > & { createdAt: Date }
  >;
  leaves: Array<
    Pick<
      LeaveApplication,
      | 'employeeId'
      | 'type'
      | 'startDate'
      | 'endDate'
      | 'reason'
      | 'status'
      | 'approvals'
      | 'currentApproverId'
    > & {
      createdAt: Date;
    }
  >;
  payslips: Array<
    Pick<
      Payslip,
      | 'employeeId'
      | 'month'
      | 'year'
      | 'basicSalary'
      | 'allowances'
      | 'deductions'
      | 'netSalary'
      | 'earningLines'
      | 'deductionLines'
    > & { createdAt: Date }
  >;
  auditLogs: Array<
    Pick<
      AuditLog,
      | 'action'
      | 'actorId'
      | 'actorEmail'
      | 'targetLabel'
      | 'changes'
      | 'createdAt'
    >
  >;
  notifications: Array<
    Pick<
      Notification,
      'userId' | 'type' | 'title' | 'message' | 'link' | 'readAt' | 'createdAt'
    >
  >;

  workplaces: Array<
    Pick<
      Workplace,
      'name' | 'latitude' | 'longitude' | 'radiusMeters' | 'isActive'
    >
  >;

  holidays: Array<Pick<Holiday, 'name' | 'date' | 'repeatsYearly'>>;

  companySettings: CompanySettingsValues[];
}

export interface DemoDatasetInput {
  now: Date;
  passwordHash: string;
}

interface DemoPerson {
  firstName: string;
  lastName: string;
  position: string;
  department: string;
  joinDate: string;
  basicSalary: number;
  allowances: number;
  deductions: number;
  bio: string;
  managerIndex?: number;
}

interface LeaveTemplate {
  person: number;
  type: LeaveType;
  status: LeaveStatus;
  from: number;
  to: number;
  filedDaysAgo: number;
  reason: string;
  approvedSteps?: number;
  rejectionNote?: string;
}

const PEOPLE: DemoPerson[] = [
  {
    firstName: 'Salma',
    lastName: 'Farouk',
    position: 'Senior UI Designer',
    department: 'Design',
    joinDate: '2023-02-01',
    basicSalary: 6500,
    allowances: 800,
    deductions: 450,
    bio: 'Designs the product experience from research to polish.',
    managerIndex: 1,
  },
  {
    firstName: 'Khaled',
    lastName: 'Mansour',
    position: 'Product Engineering Lead',
    department: 'Engineering',
    joinDate: '2022-06-15',
    basicSalary: 7800,
    allowances: 900,
    deductions: 520,
    bio: 'Leads the product squad and scales the platform APIs.',
    managerIndex: 10,
  },
  {
    firstName: 'Hana',
    lastName: 'Younes',
    position: 'Frontend Engineer',
    department: 'Engineering',
    joinDate: '2023-09-01',
    basicSalary: 7200,
    allowances: 850,
    deductions: 480,
    bio: 'Works on the web app and the design system.',
    managerIndex: 1,
  },
  {
    firstName: 'Tamer',
    lastName: 'Wahba',
    position: 'Account Executive',
    department: 'Sales',
    joinDate: '2024-01-10',
    basicSalary: 5200,
    allowances: 1200,
    deductions: 350,
    bio: 'Owns the mid-market accounts.',
    managerIndex: 10,
  },
  {
    firstName: 'Nadine',
    lastName: 'Fouad',
    position: 'HR Specialist',
    department: 'Human Resources',
    joinDate: '2022-11-20',
    basicSalary: 5600,
    allowances: 600,
    deductions: 380,
    bio: 'Recruiting, onboarding and employee relations.',
    managerIndex: 10,
  },
  {
    firstName: 'Amr',
    lastName: 'Zaki',
    position: 'Financial Analyst',
    department: 'Finance',
    joinDate: '2021-08-05',
    basicSalary: 6900,
    allowances: 700,
    deductions: 470,
    bio: 'Budgeting, forecasting and monthly close.',
    managerIndex: 10,
  },
  {
    firstName: 'Reem',
    lastName: 'Shawky',
    position: 'Junior Content Designer',
    department: 'Marketing',
    joinDate: '2024-05-02',
    basicSalary: 5000,
    allowances: 500,
    deductions: 330,
    bio: 'Writes the product copy and the editorial calendar.',
    managerIndex: 0,
  },
  {
    firstName: 'Ziad',
    lastName: 'Hamdy',
    position: 'Operations Coordinator',
    department: 'Operations',
    joinDate: '2023-04-17',
    basicSalary: 4800,
    allowances: 450,
    deductions: 310,
    bio: 'Keeps day-to-day operations on schedule.',
    managerIndex: 10,
  },
  {
    firstName: 'Farida',
    lastName: 'Lotfy',
    position: 'Support Lead',
    department: 'Customer Success',
    joinDate: '2022-03-07',
    basicSalary: 6100,
    allowances: 650,
    deductions: 420,
    bio: 'Leads the customer support team.',
    managerIndex: 10,
  },
  {
    firstName: 'Ali',
    lastName: 'Kamel',
    position: 'Systems Administrator',
    department: 'IT Support',
    joinDate: '2021-12-12',
    basicSalary: 6400,
    allowances: 700,
    deductions: 440,
    bio: 'Infrastructure, access and internal tooling.',
    managerIndex: 10,
  },
  {
    firstName: 'Dalia',
    lastName: 'Nasser',
    position: 'Head of Product',
    department: 'Product Management',
    joinDate: '2022-09-26',
    basicSalary: 8800,
    allowances: 1100,
    deductions: 610,
    bio: 'Owns the roadmap for the core product.',
  },
  {
    firstName: 'Yara',
    lastName: 'Emad',
    position: 'Junior UI Designer',
    department: 'Design',
    joinDate: '2025-02-03',
    basicSalary: 4600,
    allowances: 500,
    deductions: 320,
    bio: 'Builds interface components and prototypes.',
    managerIndex: 0,
  },
];

/**
 * The demo salaries as the accountant would write them: the allowances split
 * into the two things they pay for, and the deductions into the insurance
 * share and the tax. The totals are the figures the demo always showed, so
 * every screen and test that knew them still reads the same money, and the
 * payslip now says what each part is for.
 */
function demoComponents(person: DemoPerson): SalaryComponent[] {
  const housing = roundMoney(person.allowances * 0.6);
  const transport = roundMoney(person.allowances - housing);
  const insurancePercent =
    Math.round((person.deductions * 0.6 * 1000) / person.basicSalary) / 10;
  const insurance = roundMoney((person.basicSalary * insurancePercent) / 100);
  const tax = roundMoney(person.deductions - insurance);

  return [
    {
      name: 'Housing allowance',
      kind: SalaryComponentKind.EARNING,
      basis: SalaryComponentBasis.FIXED,
      value: housing,
    },
    {
      name: 'Transport allowance',
      kind: SalaryComponentKind.EARNING,
      basis: SalaryComponentBasis.FIXED,
      value: transport,
    },
    {
      name: 'Social insurance',
      kind: SalaryComponentKind.DEDUCTION,
      basis: SalaryComponentBasis.PERCENT_OF_BASIC,
      value: insurancePercent,
    },
    {
      name: 'Income tax',
      kind: SalaryComponentKind.DEDUCTION,
      basis: SalaryComponentBasis.FIXED,
      value: tax,
    },
  ];
}

/** The two sides of a demo payslip, ready to store. */
function payslipLines(person: DemoPerson) {
  const resolved = resolveComponents(
    person.basicSalary,
    demoComponents(person),
  );
  const lines = (kind: SalaryComponentKind) =>
    resolved
      .filter((component) => component.kind === kind)
      .map((component) => ({
        label: component.name,
        detail: component.detail,
        amount: component.amount,
      }));

  return {
    earningLines: lines(SalaryComponentKind.EARNING),
    deductionLines: lines(SalaryComponentKind.DEDUCTION),
  };
}

const LEAVE_TEMPLATES: LeaveTemplate[] = [
  {
    person: 0,
    type: LeaveType.ANNUAL,
    status: LeaveStatus.APPROVED,
    from: -21,
    to: -17,
    filedDaysAgo: 35,
    reason: 'Family trip to Alexandria',
  },
  {
    person: 0,
    type: LeaveType.CASUAL,
    status: LeaveStatus.PENDING,
    from: 6,
    to: 7,
    filedDaysAgo: 1,
    reason: 'Passport renewal appointment',
    approvedSteps: 1,
  },
  {
    person: 1,
    type: LeaveType.SICK,
    status: LeaveStatus.APPROVED,
    from: -9,
    to: -8,
    filedDaysAgo: 9,
    reason: 'Flu and fever',
  },
  {
    person: 2,
    type: LeaveType.ANNUAL,
    status: LeaveStatus.APPROVED,
    from: -1,
    to: 2,
    filedDaysAgo: 12,
    reason: 'Short break after the release',
  },
  {
    person: 3,
    type: LeaveType.CASUAL,
    status: LeaveStatus.APPROVED,
    from: 0,
    to: 0,
    filedDaysAgo: 6,
    reason: 'Moving to a new apartment',
  },
  {
    person: 4,
    type: LeaveType.ANNUAL,
    status: LeaveStatus.APPROVED,
    from: 9,
    to: 13,
    filedDaysAgo: 20,
    reason: 'Wedding leave',
  },
  {
    person: 5,
    type: LeaveType.SICK,
    status: LeaveStatus.PENDING,
    from: 3,
    to: 4,
    filedDaysAgo: 0,
    reason: 'Dental surgery recovery',
  },
  {
    person: 6,
    type: LeaveType.CASUAL,
    status: LeaveStatus.PENDING,
    from: 8,
    to: 8,
    filedDaysAgo: 2,
    reason: 'University graduation ceremony',
  },
  {
    person: 7,
    type: LeaveType.ANNUAL,
    status: LeaveStatus.REJECTED,
    from: -5,
    to: -3,
    filedDaysAgo: 14,
    reason: 'Extra vacation days during release week',
    rejectionNote: 'The release week needs the whole team.',
  },
  {
    person: 8,
    type: LeaveType.ANNUAL,
    status: LeaveStatus.PENDING,
    from: 14,
    to: 18,
    filedDaysAgo: 3,
    reason: 'Summer vacation',
  },
  {
    person: 9,
    type: LeaveType.CASUAL,
    status: LeaveStatus.REJECTED,
    from: 2,
    to: 2,
    filedDaysAgo: 4,
    reason: 'Personal errand during the audit',
    rejectionNote: 'The audit is running, please pick another day.',
  },
  {
    person: 10,
    type: LeaveType.SICK,
    status: LeaveStatus.APPROVED,
    from: -14,
    to: -12,
    filedDaysAgo: 15,
    reason: 'Medical check-up and recovery',
  },
  {
    person: 11,
    type: LeaveType.ANNUAL,
    status: LeaveStatus.PENDING,
    from: 20,
    to: 22,
    filedDaysAgo: 1,
    reason: "Cousin's wedding",
  },
  {
    person: 6,
    type: LeaveType.ANNUAL,
    status: LeaveStatus.APPROVED,
    from: -40,
    to: -38,
    filedDaysAgo: 50,
    reason: 'Family event in Mansoura',
  },
];

interface CorrectionTemplate {
  person: number;
  type: CorrectionType;
  workdaysBack: number;
  checkIn?: string;
  checkOut?: string;
  status: LeaveStatus;
  reason: string;
  evidenceUrl?: string;
  rejectionNote?: string;
}

const CORRECTION_TEMPLATES: CorrectionTemplate[] = [
  {
    person: 6,
    type: CorrectionType.MISSING_CHECK_OUT,
    workdaysBack: 1,
    checkOut: '17:30',
    status: LeaveStatus.PENDING,
    reason: 'I forgot to clock out after the content review',
  },
  {
    person: 11,
    type: CorrectionType.LOCATION_FAILED,
    workdaysBack: 2,
    checkIn: '09:05',
    checkOut: '17:15',
    status: LeaveStatus.PENDING,
    reason: 'The GPS never found the office, so I could not clock in',
    evidenceUrl: 'https://example.com/tickets/GPS-214',
  },
  {
    person: 0,
    type: CorrectionType.WRONG_TIME,
    workdaysBack: 3,
    checkIn: '08:40',
    status: LeaveStatus.PENDING,
    reason: 'I clocked in late by mistake after the stand-up',
  },
  {
    person: 0,
    type: CorrectionType.MISSING_CHECK_OUT,
    workdaysBack: 6,
    checkOut: '17:30',
    status: LeaveStatus.APPROVED,
    reason: 'The system closed my day while I was still in the design review',
  },
  {
    person: 3,
    type: CorrectionType.MISSING_CHECK_IN,
    workdaysBack: 4,
    checkIn: '09:00',
    checkOut: '17:00',
    status: LeaveStatus.REJECTED,
    reason: 'I forgot to clock in on a client visit day',
    rejectionNote:
      'Please ask the sales lead to confirm that you were on site.',
  },
  {
    person: 10,
    type: CorrectionType.MISSING_CHECK_OUT,
    workdaysBack: 5,
    checkOut: '18:00',
    status: LeaveStatus.APPROVED,
    reason: 'I left a roadmap review without clocking out',
  },
];

const CORRECTION_FILED_AFTER_HOURS = 34;
const CORRECTION_DECIDED_AFTER_HOURS = 3;

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;
const HISTORY_DAYS = 30;
const PAYSLIP_MONTHS = 3;
const OPEN_SHIFT_COUNT = 8;
const ABSENCE_RATE = 0.06;
const LATE_RATE = 0.12;
const DEMO_SEED = 20_261_119;
const AUDIT_DECISION_DELAY_HOURS = 5;

const NOTIFICATION_READ_DELAY_HOURS = 2;
const MANAGER_ASSIGNED_DAYS_AGO = 25;

const DEMO_WORKPLACES: DemoDataset['workplaces'] = [
  {
    name: 'Cairo HQ',
    latitude: 30.0444,
    longitude: 31.2357,
    radiusMeters: 150,
    isActive: true,
  },
];

interface NotificationInput {
  now: Date;
  demoEmployee: { userId: Types.ObjectId; employeeId: Types.ObjectId };
  names: string[];
  leaves: DemoDataset['leaves'];
  corrections: DemoDataset['corrections'];
  payslips: DemoDataset['payslips'];
}

const SALARY_HISTORY = [
  { person: 1, from: 7200, daysAgo: 20 },
  { person: 10, from: 8200, daysAgo: 45 },
];

const POSITION_HISTORY = {
  person: 2,
  from: 'Frontend Developer',
  daysAgo: 12,
};

interface AuditLogInput {
  now: Date;
  actor: { id: Types.ObjectId; email: string };
  staff: Array<{ person: DemoPerson; employeeId: Types.ObjectId }>;
  payslips: DemoDataset['payslips'];
}

function createRandom(seed: number) {
  let state = seed >>> 0;

  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = state;
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4_294_967_296;
  };
}

function between(random: () => number, min: number, max: number) {
  return min + random() * (max - min);
}

function daysFrom(base: Date, offset: number) {
  return new Date(base.getTime() + offset * DAY_MS);
}

function isWorkday(day: Date) {
  const weekday = day.getUTCDay();
  return weekday !== 5 && weekday !== 6;
}

/** The public holidays the company keeps, one of them a recent day off. */
function buildDemoHolidays(today: Date): DemoDataset['holidays'] {
  const year = today.getUTCFullYear();
  let offsite = daysFrom(today, -6);
  while (!isWorkday(offsite)) offsite = daysFrom(offsite, -1);

  return [
    {
      name: 'Coptic Christmas',
      date: new Date(Date.UTC(year, 0, 7)),
      repeatsYearly: true,
    },
    {
      name: 'Labour Day',
      date: new Date(Date.UTC(year, 4, 1)),
      repeatsYearly: true,
    },
    {
      name: 'Revolution Day',
      date: new Date(Date.UTC(year, 6, 23)),
      repeatsYearly: true,
    },
    {
      name: 'Company offsite',
      date: offsite,
      repeatsYearly: false,
    },
  ];
}

function dayTypeFor(hours: number) {
  if (hours >= 8) return DayType.FULL_DAY;
  if (hours >= 6) return DayType.THREE_QUARTER_DAY;
  if (hours >= 4) return DayType.HALF_DAY;
  return DayType.SHORT_DAY;
}

function isOnApprovedLeave(
  leaves: DemoDataset['leaves'],
  employeeId: Types.ObjectId,
  day: Date,
) {
  return leaves.some(
    (leave) =>
      leave.status === LeaveStatus.APPROVED &&
      leave.employeeId.equals(employeeId) &&
      leave.startDate.getTime() <= day.getTime() &&
      day.getTime() <= leave.endDate.getTime(),
  );
}

function buildShift(
  employeeId: Types.ObjectId,
  day: Date,
  random: () => number,
): DemoDataset['attendance'][number] {
  const late = random() < LATE_RATE;
  const startMinute = Math.round(
    late ? between(random, 425, 470) : between(random, 375, 418),
  );
  const hours = Math.round(between(random, 6.5, 9.5) * 100) / 100;
  const checkIn = new Date(day.getTime() + startMinute * 60_000);

  return {
    employeeId,
    date: day,
    checkIn,
    checkOut: new Date(checkIn.getTime() + hours * HOUR_MS),
    status: late ? AttendanceStatus.LATE : AttendanceStatus.PRESENT,
    workingHours: hours,
    dayType: dayTypeFor(hours),
  };
}

function approverChain(
  personIndex: number,
  staff: Array<{
    person: DemoPerson;
    userId: Types.ObjectId;
    employeeId: Types.ObjectId;
  }>,
): ManagerRef[] {
  const chain: ManagerRef[] = [];
  let next = PEOPLE[personIndex].managerIndex;

  while (next !== undefined) {
    const manager = staff[next];
    chain.push({
      employeeId: String(manager.employeeId),
      userId: String(manager.userId),
      name: fullName(manager.person),
      position: manager.person.position,
    });
    next = manager.person.managerIndex;
  }

  return chain;
}

function settleApprovals(
  template: LeaveTemplate,
  approvers: ManagerRef[],
  { now, createdAt }: { now: Date; createdAt: Date },
) {
  let flow = openApprovals(approvers);
  let decisions = 0;
  const decidedAt = () =>
    new Date(
      Math.min(
        now.getTime(),
        createdAt.getTime() +
          (decisions + 1) * AUDIT_DECISION_DELAY_HOURS * HOUR_MS,
      ),
    );

  if (template.status === LeaveStatus.REJECTED) {
    return decideApproval(
      flow.steps,
      LeaveStatus.REJECTED,
      template.rejectionNote ?? null,
      decidedAt(),
    );
  }

  // A request with nobody above the employee opens on the admin step, so an
  // approved template still needs one decision to close it.
  const approvals =
    template.status === LeaveStatus.APPROVED
      ? Math.max(approvers.length, 1)
      : (template.approvedSteps ?? 0);

  while (decisions < approvals) {
    flow = decideApproval(flow.steps, LeaveStatus.APPROVED, null, decidedAt());
    decisions += 1;
  }

  return flow;
}

function preStateFor(type: CorrectionType, day: Date): DayRecord | null {
  if (type === CorrectionType.MISSING_CHECK_OUT) {
    const checkIn = cairoInstant(day, '08:50');
    const checkOut = cairoInstant(day, DEFAULT_COMPANY_SETTINGS.workdayEnd);
    const hours = hoursBetween(checkIn, checkOut);

    return {
      checkIn,
      checkOut,
      status: statusFor(checkIn),
      workingHours: hours,
      dayType: dayTypeFor(hours),
      autoClosed: true,
    };
  }
  if (type === CorrectionType.WRONG_TIME) {
    const checkIn = cairoInstant(day, '09:20');
    const checkOut = cairoInstant(day, '17:30');
    const hours = hoursBetween(checkIn, checkOut);

    return {
      checkIn,
      checkOut,
      status: statusFor(checkIn),
      workingHours: hours,
      dayType: dayTypeFor(hours),
      autoClosed: false,
    };
  }

  return null;
}

function replaceDay(
  attendance: DemoDataset['attendance'],
  employeeId: Types.ObjectId,
  day: Date,
  record: (DayRecord & { corrected?: boolean }) | null,
) {
  for (let index = attendance.length - 1; index >= 0; index -= 1) {
    const item = attendance[index];
    if (
      item.employeeId.equals(employeeId) &&
      item.date.getTime() === day.getTime()
    ) {
      attendance.splice(index, 1);
    }
  }
  if (!record) return;

  attendance.push({
    employeeId,
    date: day,
    checkIn: record.checkIn,
    checkOut: record.checkOut,
    status: record.status,
    workingHours: record.workingHours,
    dayType: record.dayType,
    autoClosed: record.autoClosed,
    corrected: record.corrected ?? false,
  });
}

interface CorrectionBuildInput {
  now: Date;
  staff: Array<{
    person: DemoPerson;
    userId: Types.ObjectId;
    employeeId: Types.ObjectId;
  }>;
  attendance: DemoDataset['attendance'];
  workdays: Date[];
}

function buildCorrections({
  now,
  staff,
  attendance,
  workdays,
}: CorrectionBuildInput): DemoDataset['corrections'] {
  return CORRECTION_TEMPLATES.map((template) => {
    const day = workdays[workdays.length - template.workdaysBack];
    const employeeId = staff[template.person].employeeId;
    const createdAt = new Date(
      Math.min(
        now.getTime(),
        day.getTime() + CORRECTION_FILED_AFTER_HOURS * HOUR_MS,
      ),
    );
    const decidedAt = new Date(
      Math.min(
        now.getTime(),
        createdAt.getTime() + CORRECTION_DECIDED_AFTER_HOURS * HOUR_MS,
      ),
    );
    const input: CorrectionInput = {
      type: template.type,
      date: day,
      checkIn: template.checkIn ? cairoInstant(day, template.checkIn) : null,
      checkOut: template.checkOut ? cairoInstant(day, template.checkOut) : null,
    };

    const before = preStateFor(template.type, day);
    replaceDay(attendance, employeeId, day, before);

    let flow = openApprovals(approverChain(template.person, staff).slice(0, 1));
    if (template.status === LeaveStatus.REJECTED) {
      flow = decideApproval(
        flow.steps,
        LeaveStatus.REJECTED,
        template.rejectionNote ?? null,
        decidedAt,
      );
    } else if (
      template.status === LeaveStatus.APPROVED &&
      flow.status === LeaveStatus.PENDING
    ) {
      flow = decideApproval(flow.steps, LeaveStatus.APPROVED, null, decidedAt);
    }

    let previous: DayRecord | null = null;
    let applied: DayRecord | null = null;
    if (flow.status === LeaveStatus.APPROVED) {
      const plan = planCorrection(input, before, cairoDay(createdAt));
      if (!plan.ok) throw new Error(`Invalid demo correction: ${plan.problem}`);

      previous = before;
      applied = { ...plan.fields, autoClosed: false };
      replaceDay(attendance, employeeId, day, { ...applied, corrected: true });
    }

    return {
      employeeId,
      date: day,
      type: template.type,
      reason: template.reason,
      evidenceUrl: template.evidenceUrl ?? null,
      proposedCheckIn: input.checkIn,
      proposedCheckOut: input.checkOut,
      status: flow.status,
      approvals: flow.steps.map((step) => ({
        ...step,
        approverId: step.approverId
          ? new mongoose.Types.ObjectId(step.approverId)
          : null,
      })),
      currentApproverId: flow.currentApproverId
        ? new mongoose.Types.ObjectId(flow.currentApproverId)
        : null,
      previous,
      applied,
      createdAt,
    };
  });
}

function buildAuditLogs({
  now,
  actor,
  staff,
  payslips,
}: AuditLogInput): DemoDataset['auditLogs'] {
  const names = staff.map(({ person }) => fullName(person));
  const nameByEmployee = new Map(
    staff.map(
      ({ person, employeeId }) =>
        [String(employeeId), fullName(person)] as const,
    ),
  );

  const entry = (
    action: AuditAction,
    targetLabel: string,
    changes: AuditChange[],
    createdAt: Date,
  ): DemoDataset['auditLogs'][number] => ({
    action,
    actorId: actor.id,
    actorEmail: actor.email,
    targetLabel,
    changes,
    createdAt: new Date(Math.min(now.getTime(), createdAt.getTime())),
  });

  const assignments = staff.flatMap(({ person }, index) =>
    person.managerIndex === undefined
      ? []
      : [
          entry(
            AuditAction.EMPLOYEE_UPDATED,
            names[index],
            [
              {
                field: 'manager',
                from: null,
                to: names[person.managerIndex],
              },
            ],
            new Date(
              now.getTime() - (MANAGER_ASSIGNED_DAYS_AGO + index) * DAY_MS,
            ),
          ),
        ],
  );

  const newestPayslip = Math.max(
    ...payslips.map((payslip) => payslip.createdAt.getTime()),
  );
  const issued = payslips
    .filter((payslip) => payslip.createdAt.getTime() === newestPayslip)
    .map((payslip) =>
      entry(
        AuditAction.PAYSLIP_CREATED,
        `${nameByEmployee.get(String(payslip.employeeId)) ?? ''} - ${String(payslip.month).padStart(2, '0')}/${payslip.year}`,
        describeValues({
          month: payslip.month,
          year: payslip.year,
          basicSalary: payslip.basicSalary,
          allowances: payslip.allowances,
          deductions: payslip.deductions,
          netSalary: payslip.netSalary,
        }),
        payslip.createdAt,
      ),
    );

  const raises = SALARY_HISTORY.map(({ person, from, daysAgo }) =>
    entry(
      AuditAction.SALARY_UPDATED,
      names[person],
      [{ field: 'basicSalary', from, to: PEOPLE[person].basicSalary }],
      new Date(now.getTime() - daysAgo * DAY_MS),
    ),
  );

  const retitled = entry(
    AuditAction.EMPLOYEE_UPDATED,
    names[POSITION_HISTORY.person],
    [
      {
        field: 'position',
        from: POSITION_HISTORY.from,
        to: PEOPLE[POSITION_HISTORY.person].position,
      },
    ],
    new Date(now.getTime() - POSITION_HISTORY.daysAgo * DAY_MS),
  );

  return [...assignments, ...issued, ...raises, retitled];
}

function buildNotifications({
  now,
  demoEmployee,
  names,
  leaves,
  corrections,
  payslips,
}: NotificationInput): DemoDataset['notifications'] {
  const entry = (
    userId: Types.ObjectId,
    content: NotificationContent,
    createdAt: Date,
    read: boolean,
  ): DemoDataset['notifications'][number] => {
    const created = new Date(Math.min(now.getTime(), createdAt.getTime()));

    return {
      userId,
      ...content,
      readAt: read
        ? new Date(
            Math.min(
              now.getTime(),
              created.getTime() + NOTIFICATION_READ_DELAY_HOURS * HOUR_MS,
            ),
          )
        : null,
      createdAt: created,
    };
  };

  const periodOf = (index: number) =>
    formatLeavePeriod(leaves[index].startDate, leaves[index].endDate);

  const requests = LEAVE_TEMPLATES.flatMap((template, index) =>
    leaves[index].currentApproverId?.equals(demoEmployee.employeeId)
      ? [
          entry(
            demoEmployee.userId,
            leaveRequestedContent({
              employeeName: names[template.person],
              leaveType: template.type,
              period: periodOf(index),
            }),
            leaves[index].createdAt,
            false,
          ),
        ]
      : [],
  );

  const decisions = LEAVE_TEMPLATES.flatMap((template, index) =>
    template.person === 0 && template.status !== LeaveStatus.PENDING
      ? [
          entry(
            demoEmployee.userId,
            leaveDecisionContent({
              status: template.status,
              leaveType: template.type,
              period: periodOf(index),
            }),
            new Date(
              leaves[index].createdAt.getTime() +
                AUDIT_DECISION_DELAY_HOURS * HOUR_MS,
            ),
            true,
          ),
        ]
      : [],
  );

  const correctionRequests = corrections.flatMap((correction, index) =>
    correction.currentApproverId?.equals(demoEmployee.employeeId)
      ? [
          entry(
            demoEmployee.userId,
            correctionRequestedContent({
              employeeName: names[CORRECTION_TEMPLATES[index].person],
              date: formatCairoDate(correction.date),
            }),
            correction.createdAt,
            false,
          ),
        ]
      : [],
  );

  const correctionDecisions = corrections.flatMap((correction, index) =>
    CORRECTION_TEMPLATES[index].person === 0 &&
    correction.status !== LeaveStatus.PENDING
      ? [
          entry(
            demoEmployee.userId,
            correctionDecidedContent({
              status: correction.status,
              date: formatCairoDate(correction.date),
            }),
            new Date(
              correction.createdAt.getTime() +
                CORRECTION_DECIDED_AFTER_HOURS * HOUR_MS,
            ),
            true,
          ),
        ]
      : [],
  );

  const latestPayslip = payslips
    .filter((payslip) => payslip.employeeId.equals(demoEmployee.employeeId))
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];
  const issued = latestPayslip
    ? [
        entry(
          demoEmployee.userId,
          payslipIssuedContent(
            `${String(latestPayslip.month).padStart(2, '0')}/${latestPayslip.year}`,
          ),
          latestPayslip.createdAt,
          false,
        ),
      ]
    : [];

  return [
    ...requests,
    ...correctionRequests,
    ...decisions,
    ...correctionDecisions,
    ...issued,
  ];
}

export function buildDemoDataset({
  now,
  passwordHash,
}: DemoDatasetInput): DemoDataset {
  const random = createRandom(DEMO_SEED);
  const today = cairoDay(now);

  const staff = PEOPLE.map((person, index) => ({
    person,
    index,
    userId: new mongoose.Types.ObjectId(),
    employeeId: new mongoose.Types.ObjectId(),
    email:
      `${person.firstName}.${person.lastName}@${DEMO_EMAIL_DOMAIN}`.toLowerCase(),
  }));

  const users: DemoDataset['users'] = [
    {
      _id: new mongoose.Types.ObjectId(),
      email: DEMO_ADMIN_EMAIL,
      password: passwordHash,
      role: Role.ADMIN,
      isOwnerAdmin: true,
    },
    ...staff.map(({ userId, email }) => ({
      _id: userId,
      email,
      password: passwordHash,
      role: Role.EMPLOYEE,
    })),
  ];

  const employees: DemoDataset['employees'] = staff.map(
    ({ person, index, userId, employeeId, email }) => ({
      _id: employeeId,
      userId,
      firstName: person.firstName,
      lastName: person.lastName,
      email,
      phone: `01000000${String(index).padStart(3, '0')}`,
      position: person.position,
      department: person.department,
      joinDate: new Date(`${person.joinDate}T00:00:00.000Z`),
      bio: person.bio,
      managerId:
        person.managerIndex === undefined
          ? null
          : staff[person.managerIndex].employeeId,
    }),
  );

  const salaries: DemoDataset['salaries'] = staff.map(
    ({ person, employeeId }) => ({
      employeeId,
      basicSalary: person.basicSalary,
      components: demoComponents(person),
    }),
  );

  const leaves: DemoDataset['leaves'] = LEAVE_TEMPLATES.map((template) => {
    const createdAt = new Date(now.getTime() - template.filedDaysAgo * DAY_MS);
    const flow = settleApprovals(
      template,
      approverChain(template.person, staff),
      {
        now,
        createdAt,
      },
    );

    return {
      employeeId: staff[template.person].employeeId,
      type: template.type,
      startDate: daysFrom(today, template.from),
      endDate: daysFrom(today, template.to),
      reason: template.reason,
      status: flow.status,
      approvals: flow.steps.map((step) => ({
        ...step,
        approverId: step.approverId
          ? new mongoose.Types.ObjectId(step.approverId)
          : null,
      })),
      currentApproverId: flow.currentApproverId
        ? new mongoose.Types.ObjectId(flow.currentApproverId)
        : null,
      createdAt,
    };
  });

  const holidays = buildDemoHolidays(today);
  const holidayCalendar = calendarFrom(holidays);

  const attendance: DemoDataset['attendance'] = [];
  const pastWorkdays = Array.from({ length: HISTORY_DAYS }, (_, index) =>
    daysFrom(today, index - HISTORY_DAYS),
  ).filter((day) => isWorkday(day) && !isHolidayDay(holidayCalendar, day));

  // The last few days are recent enough that a missed one shows as an absence.
  const recent = new Set(pastWorkdays.slice(-3).map((day) => day.getTime()));

  for (const { employeeId } of staff) {
    for (const day of pastWorkdays) {
      if (isOnApprovedLeave(leaves, employeeId, day)) continue;

      if (random() < ABSENCE_RATE) {
        if (recent.has(day.getTime())) {
          attendance.push({
            employeeId,
            date: day,
            checkIn: null,
            checkOut: null,
            status: AttendanceStatus.ABSENT,
            workingHours: null,
            dayType: null,
          });
        }
        continue;
      }

      attendance.push(buildShift(employeeId, day, random));
    }
  }

  if (isWorkday(today)) {
    staff.slice(1, 1 + OPEN_SHIFT_COUNT).forEach(({ employeeId }, position) => {
      if (isOnApprovedLeave(leaves, employeeId, today)) return;

      const earliest = today.getTime() - 2 * HOUR_MS + 60_000;
      const wanted = now.getTime() - (35 + position * 11) * 60_000;

      attendance.push({
        employeeId,
        date: today,
        checkIn: new Date(Math.min(now.getTime(), Math.max(earliest, wanted))),
        checkOut: null,
        status: AttendanceStatus.PRESENT,
        workingHours: null,
        dayType: null,
      });
    });
  }

  const corrections = buildCorrections({
    now,
    staff,
    attendance,
    workdays: pastWorkdays,
  });

  // A demo that never shows an absence cannot show the absence feature, so the
  // last working day gets two of them whatever the random draw did.
  const lastWorkday = pastWorkdays[pastWorkdays.length - 1];
  const recorded = new Set(
    attendance
      .filter((record) => record.date.getTime() === lastWorkday.getTime())
      .map((record) => String(record.employeeId)),
  );
  const missing = staff
    .filter(
      ({ employeeId }) =>
        !recorded.has(String(employeeId)) &&
        !isOnApprovedLeave(leaves, employeeId, lastWorkday),
    )
    .slice(0, 2);

  for (const { employeeId } of missing) {
    attendance.push({
      employeeId,
      date: lastWorkday,
      checkIn: null,
      checkOut: null,
      status: AttendanceStatus.ABSENT,
      workingHours: null,
      dayType: null,
    });
  }

  const payslips: DemoDataset['payslips'] = [];

  for (const { person, employeeId } of staff) {
    for (let monthsBack = 1; monthsBack <= PAYSLIP_MONTHS; monthsBack += 1) {
      const target = new Date(
        Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - monthsBack, 1),
      );

      payslips.push({
        employeeId,
        month: target.getUTCMonth() + 1,
        year: target.getUTCFullYear(),
        basicSalary: person.basicSalary,
        allowances: person.allowances,
        deductions: person.deductions,
        netSalary: person.basicSalary + person.allowances - person.deductions,
        ...payslipLines(person),
        createdAt: new Date(
          Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 1, 10),
        ),
      });
    }
  }

  const auditLogs = buildAuditLogs({
    now,
    actor: { id: users[0]._id, email: DEMO_ADMIN_EMAIL },
    staff,
    payslips,
  });

  const notifications = buildNotifications({
    now,
    demoEmployee: {
      userId: staff[0].userId,
      employeeId: staff[0].employeeId,
    },
    names: staff.map(({ person }) => fullName(person)),
    leaves,
    corrections,
    payslips,
  });

  return {
    users,
    employees,
    salaries,
    attendance,
    corrections,
    leaves,
    payslips,
    auditLogs,
    notifications,
    workplaces: DEMO_WORKPLACES,
    holidays,
    companySettings: [{ ...DEFAULT_COMPANY_SETTINGS }],
  };
}
