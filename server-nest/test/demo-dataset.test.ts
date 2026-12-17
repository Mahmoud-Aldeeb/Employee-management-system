import { describe, expect, it } from 'vitest';
import { AttendanceStatus } from '../src/common/enums/attendance-status.enum.js';
import { DEPARTMENTS } from '../src/common/constants/departments.js';
import { DayType } from '../src/common/enums/day-type.enum.js';
import { LeaveStatus } from '../src/common/enums/leave-status.enum.js';
import { Role } from '../src/common/enums/role.enum.js';
import { cairoDay } from '../src/common/utils/cairo-time.js';
import { buildDemoDataset } from '../src/demo/demo-dataset.js';
import {
  DEMO_ADMIN_EMAIL,
  DEMO_EMPLOYEE_EMAIL,
  isDemoEmail,
} from '../src/demo/demo.constants.js';
import {
  findHierarchyProblem,
  managersAbove,
  MAX_MANAGER_LEVELS,
  type ManagerLinks,
} from '../src/employees/manager-hierarchy.js';

const NOW = new Date('2026-11-19T10:00:00Z');
const dataset = buildDemoDataset({ now: NOW, passwordHash: 'hash' });
const today = cairoDay(NOW);

describe('demo dataset', () => {
  it('builds the expected amount of data', () => {
    expect(dataset.users).toHaveLength(13);
    expect(dataset.employees).toHaveLength(12);
    expect(dataset.salaries).toHaveLength(12);
    expect(dataset.payslips).toHaveLength(36);
  });

  it('keeps every account on the demo domain with unique emails', () => {
    const emails = dataset.users.map((user) => user.email);

    expect(emails.every(isDemoEmail)).toBe(true);
    expect(new Set(emails).size).toBe(emails.length);
    expect(
      dataset.users.find((user) => user.email === DEMO_ADMIN_EMAIL)?.role,
    ).toBe(Role.ADMIN);
    expect(
      dataset.users.filter((user) => user.role === Role.EMPLOYEE),
    ).toHaveLength(12);
  });

  it('uses only valid departments and links employees to their users', () => {
    const userIds = new Set(dataset.users.map((user) => String(user._id)));

    for (const employee of dataset.employees) {
      expect(DEPARTMENTS).toContain(employee.department);
      expect(userIds.has(String(employee.userId))).toBe(true);
    }
    expect(
      dataset.employees.some(
        (employee) => employee.email === DEMO_EMPLOYEE_EMAIL,
      ),
    ).toBe(true);
  });

  it('seeds one valid reporting hierarchy around the demo employee', () => {
    const links: ManagerLinks = new Map(
      dataset.employees.map((employee) => [
        String(employee._id),
        employee.managerId ? String(employee.managerId) : null,
      ]),
    );
    const demoEmployee = dataset.employees.find(
      (employee) => employee.email === DEMO_EMPLOYEE_EMAIL,
    );
    const demoId = String(demoEmployee?._id);

    expect([...links.values()].filter((id) => id === null)).toHaveLength(1);
    for (const [id, managerId] of links) {
      if (managerId === null) continue;

      expect(links.has(managerId)).toBe(true);
      expect(findHierarchyProblem(links, id, managerId)).toBeNull();
      expect(managersAbove(links, id).length).toBeLessThanOrEqual(
        MAX_MANAGER_LEVELS,
      );
    }
    expect(managersAbove(links, demoId).length).toBeGreaterThanOrEqual(2);
    expect([...links.values()]).toContain(demoId);
  });

  it('never creates two attendance records for the same employee and day', () => {
    const keys = dataset.attendance.map(
      (record) => `${String(record.employeeId)}-${record.date.getTime()}`,
    );

    expect(new Set(keys).size).toBe(keys.length);
  });

  it('only records attendance on work days with consistent hours', () => {
    for (const record of dataset.attendance) {
      expect([5, 6]).not.toContain(record.date.getUTCDay());

      if (record.checkOut && record.workingHours !== null && record.checkIn) {
        expect(record.checkOut.getTime()).toBeGreaterThan(
          record.checkIn.getTime(),
        );
        const expected =
          record.workingHours >= 8
            ? DayType.FULL_DAY
            : record.workingHours >= 6
              ? DayType.THREE_QUARTER_DAY
              : DayType.HALF_DAY;
        expect(record.dayType).toBe(expected);
      }
    }
  });

  it('leaves the demo employee free to clock in today', () => {
    const demoEmployee = dataset.employees.find(
      (employee) => employee.email === DEMO_EMPLOYEE_EMAIL,
    );
    const todayRecords = dataset.attendance.filter(
      (record) =>
        String(record.employeeId) === String(demoEmployee?._id) &&
        record.date.getTime() === today.getTime(),
    );

    expect(todayRecords).toHaveLength(0);
    expect(
      dataset.attendance.some(
        (record) => record.date.getTime() === today.getTime(),
      ),
    ).toBe(true);
  });

  it('marks late arrivals consistently', () => {
    const statuses = new Set(dataset.attendance.map((record) => record.status));

    expect(statuses.has(AttendanceStatus.PRESENT)).toBe(true);
    expect(statuses.has(AttendanceStatus.LATE)).toBe(true);
  });

  it('creates one payslip per employee and month with the right net amount', () => {
    const keys = dataset.payslips.map(
      (payslip) =>
        `${String(payslip.employeeId)}-${payslip.year}-${payslip.month}`,
    );

    expect(new Set(keys).size).toBe(keys.length);
    for (const payslip of dataset.payslips) {
      expect(payslip.netSalary).toBe(
        payslip.basicSalary + payslip.allowances - payslip.deductions,
      );
    }
    expect(
      dataset.payslips.some(
        (payslip) => payslip.month === 10 && payslip.year === 2026,
      ),
    ).toBe(true);
  });

  it('covers every leave status with valid date ranges', () => {
    const statuses = new Set(dataset.leaves.map((leave) => leave.status));
    const employeeIds = new Set(
      dataset.employees.map((employee) => String(employee._id)),
    );

    expect(statuses).toEqual(
      new Set([
        LeaveStatus.PENDING,
        LeaveStatus.APPROVED,
        LeaveStatus.REJECTED,
      ]),
    );
    for (const leave of dataset.leaves) {
      expect(leave.startDate.getTime()).toBeLessThanOrEqual(
        leave.endDate.getTime(),
      );
      expect(employeeIds.has(String(leave.employeeId))).toBe(true);
    }
  });

  it('keeps every leave consistent with its approval chain', () => {
    const byId = new Map(
      dataset.employees.map((employee) => [String(employee._id), employee]),
    );

    for (const leave of dataset.leaves) {
      const requester = byId.get(String(leave.employeeId));
      const steps = leave.approvals;
      const pending = steps.find((step) => step.status === LeaveStatus.PENDING);

      expect(steps.length).toBeGreaterThan(0);
      steps.forEach((step, index) => expect(step.level).toBe(index + 1));

      if (requester?.managerId === null) {
        // Nobody sits above them, so the request opened on the admin step.
        expect(steps).toHaveLength(1);
        expect(steps[0].approverId).toBeNull();
        expect(steps[0].auto).toBe(false);
      } else {
        expect(String(steps[0].approverId)).toBe(String(requester?.managerId));
      }

      if (leave.status === LeaveStatus.APPROVED) {
        expect(
          steps.every((step) => step.status === LeaveStatus.APPROVED),
        ).toBe(true);
        expect(leave.currentApproverId).toBeNull();
      }
      if (leave.status === LeaveStatus.REJECTED) {
        const rejected = steps.filter(
          (step) => step.status === LeaveStatus.REJECTED,
        );
        expect(rejected).toHaveLength(1);
        expect(rejected[0].note).toBeTruthy();
        expect(leave.currentApproverId).toBeNull();
      }
      if (leave.status === LeaveStatus.PENDING) {
        expect(pending).toBeDefined();
        expect(String(leave.currentApproverId)).toBe(String(pending?.approverId));
      }
    }
  });

  it('shows the demo employee a partly approved request and requests waiting for them', () => {
    const demoEmployee = dataset.employees.find(
      (employee) => employee.email === DEMO_EMPLOYEE_EMAIL,
    );
    const own = dataset.leaves.filter(
      (leave) => String(leave.employeeId) === String(demoEmployee?._id),
    );
    const partlyApproved = own.find(
      (leave) =>
        leave.status === LeaveStatus.PENDING &&
        leave.approvals.some((step) => step.status === LeaveStatus.APPROVED),
    );
    const waitingForThem = dataset.leaves.filter(
      (leave) => String(leave.currentApproverId) === String(demoEmployee?._id),
    );

    expect(partlyApproved).toBeDefined();
    expect(waitingForThem.length).toBeGreaterThanOrEqual(2);
  });

  it('seeds correction requests that match the attendance they describe', () => {
    const demoEmployee = dataset.employees.find(
      (employee) => employee.email === DEMO_EMPLOYEE_EMAIL,
    );
    const recordOf = (employeeId: unknown, date: Date) =>
      dataset.attendance.find(
        (record) =>
          String(record.employeeId) === String(employeeId) &&
          record.date.getTime() === date.getTime(),
      );

    for (const correction of dataset.corrections) {
      const record = recordOf(correction.employeeId, correction.date);

      expect(correction.approvals).toHaveLength(1);
      if (correction.status === LeaveStatus.APPROVED) {
        expect(correction.applied).not.toBeNull();
        expect(record?.corrected).toBe(true);
        expect(record?.autoClosed).toBe(false);
        expect(record?.checkOut?.getTime()).toBe(
          correction.applied?.checkOut?.getTime(),
        );
      } else {
        expect(correction.applied).toBeNull();
        expect(record?.corrected ?? false).toBe(false);
      }
      if (correction.status === LeaveStatus.PENDING) {
        expect(String(correction.currentApproverId)).toBe(
          String(correction.approvals[0].approverId),
        );
      }
    }

    const waitingForDemo = dataset.corrections.filter(
      (correction) =>
        String(correction.currentApproverId) === String(demoEmployee?._id),
    );
    expect(waitingForDemo.length).toBeGreaterThanOrEqual(2);
    expect(
      dataset.corrections.some(
        (correction) =>
          correction.status === LeaveStatus.REJECTED &&
          Boolean(correction.approvals[0].note),
      ),
    ).toBe(true);
    expect(
      dataset.corrections.some(
        (correction) => correction.approvals[0].approverId === null,
      ),
    ).toBe(true);
    expect(
      dataset.attendance.some((record) => record.autoClosed === true),
    ).toBe(true);
  });

  it('is repeatable apart from generated ids', () => {
    const again = buildDemoDataset({ now: NOW, passwordHash: 'hash' });

    expect(again.attendance).toHaveLength(dataset.attendance.length);
    expect(again.leaves.map((leave) => leave.reason)).toEqual(
      dataset.leaves.map((leave) => leave.reason),
    );
  });
});
