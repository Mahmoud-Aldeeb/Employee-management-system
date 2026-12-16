import { getModelToken } from '@nestjs/mongoose';
import { Types, type Model } from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AdminPermission } from '../src/common/enums/admin-permission.enum.js';
import { Role } from '../src/common/enums/role.enum.js';
import {
  DEMO_ADMIN_EMAIL,
  DEMO_EMAIL_PATTERN,
} from '../src/demo/demo.constants.js';
import { AttendanceCorrection } from '../src/attendance/schemas/attendance-correction.schema.js';
import { Employee } from '../src/employees/schemas/employee.schema.js';
import { LeaveApplication } from '../src/leave/schemas/leave-application.schema.js';
import { employeePayload, leaveWindow } from './utils/factories.js';
import { createTestContext } from './utils/test-app.js';

const ADMIN = { email: 'admin@test.local', password: 'Admin#12345' };
const DEMO_DOMAIN = '@demo.example.com';
const SARA = employeePayload('sara.scope@test.local', { firstName: 'Sara' });
const OMAR = employeePayload('omar.scope@test.local', {
  firstName: 'Omar',
  department: 'Sales',
});

interface EmployeeRow {
  id: string;
  email: string;
  phone: string;
  position: string;
  employmentStatus: string;
  managerId: string | null;
}

interface EmployeePage {
  total: number;
  data: EmployeeRow[];
}

interface AdminRow {
  id: string;
  email: string;
  isOwnerAdmin: boolean;
  permissions: AdminPermission[];
  employee: { id: string; name: string } | null;
}

describe('Demo and real data', () => {
  let ctx: Awaited<ReturnType<typeof createTestContext>>;
  let real: Awaited<ReturnType<typeof ctx.login>>;
  let saraEmployeeId: string;
  let omarEmployeeId: string;
  let demoEmployees: number;

  async function demoLogin() {
    const agent = request.agent(ctx.server);
    const login = await agent.post('/api/demo/login').send({ role: 'admin' });
    expect(login.status).toBe(200);
    return agent;
  }

  function lastWeekday(daysBack: number) {
    const day = new Date(Date.now() - daysBack * 24 * 60 * 60 * 1000);
    while ([5, 6].includes(day.getUTCDay())) {
      day.setUTCDate(day.getUTCDate() - 1);
    }
    return day.toISOString().slice(0, 10);
  }

  async function employeeRow(
    agent: Awaited<ReturnType<typeof ctx.login>>,
    search: string,
  ) {
    const page = (await agent.get(`/api/employees?limit=50&search=${search}`))
      .body as EmployeePage;
    expect(page.data.length).toBe(1);
    return page.data[0];
  }

  async function adminRows(agent: Awaited<ReturnType<typeof ctx.login>>) {
    const response = await agent.get('/api/admin-access/admins');
    expect(response.status).toBe(200);
    return response.body.data as AdminRow[];
  }

  beforeAll(async () => {
    ctx = await createTestContext({ demoMode: true });
    await ctx.createUser(ADMIN.email, ADMIN.password, Role.ADMIN);
    real = await ctx.login(ADMIN.email, ADMIN.password, 'admin');
    const sara = await real.post('/api/employees').send(SARA);
    expect(sara.status).toBe(201);
    saraEmployeeId = sara.body.employee._id;
    const omar = await real.post('/api/employees').send(OMAR);
    expect(omar.status).toBe(201);
    omarEmployeeId = omar.body.employee._id;

    // A second admin of the real company, so the two companies each have an
    // admin account the other one must not see.
    const granted = await real
      .post('/api/admin-access/admins')
      .send({ employeeId: saraEmployeeId, permissions: [] });
    expect(granted.status).toBe(201);

    await demoLogin();

    const employees = ctx.app.get<Model<Employee>>(
      getModelToken(Employee.name),
      { strict: false },
    );
    demoEmployees = await employees.countDocuments({
      email: DEMO_EMAIL_PATTERN,
    });
    expect(demoEmployees).toBeGreaterThan(0);
  });

  afterAll(async () => {
    await ctx.close();
  });

  it('gives each viewer their own employees, dashboard and analytics', async () => {
    const demo = await demoLogin();

    const realList = (await real.get('/api/employees?limit=50'))
      .body as EmployeePage;
    const demoList = (await demo.get('/api/employees?limit=50'))
      .body as EmployeePage;

    expect(realList.total).toBe(2);
    expect(realList.data.map((row) => row.email).sort()).toEqual(
      [SARA.email, OMAR.email].sort(),
    );
    expect(demoList.total).toBe(demoEmployees);
    expect(demoList.data.every((row) => row.email.endsWith(DEMO_DOMAIN))).toBe(
      true,
    );

    const realDashboard = (await real.get('/api/dashboard')).body;
    const demoDashboard = (await demo.get('/api/dashboard')).body;

    expect(realDashboard.totalEmployees).toBe(2);
    expect(realDashboard.pendingLeaves).toBe(0);
    expect(realDashboard.whosOut).toEqual([]);
    expect(demoDashboard.totalEmployees).toBe(demoEmployees);
    expect(demoDashboard.pendingLeaves).toBeGreaterThan(0);

    const realAnalytics = (await real.get('/api/analytics')).body;
    const demoAnalytics = (await demo.get('/api/analytics')).body;

    expect(realAnalytics.data.summary.totalActiveEmployees).toBe(2);
    expect(realAnalytics.data.monthlyAttendance).toEqual([]);
    expect(realAnalytics.data.leaveStats.PENDING).toBe(0);
    expect(demoAnalytics.data.summary.totalActiveEmployees).toBe(demoEmployees);
  });

  it('gives each viewer only the admin accounts of its own company', async () => {
    const demo = await demoLogin();

    const realAdmins = await adminRows(real);
    const demoAdmins = await adminRows(demo);

    expect(realAdmins.map((row) => row.email).sort()).toEqual(
      [ADMIN.email, SARA.email].sort(),
    );
    expect(realAdmins.some((row) => row.email.endsWith(DEMO_DOMAIN))).toBe(
      false,
    );

    expect(demoAdmins.map((row) => row.email)).toEqual([DEMO_ADMIN_EMAIL]);
    expect(demoAdmins[0].employee).toBeNull();
  });

  it('refuses every admin-access route that names the other company', async () => {
    const demo = await demoLogin();

    const sara = (await adminRows(real)).find(
      (row) => row.email === SARA.email,
    );
    expect(sara).toBeDefined();
    const demoAdmin = (await adminRows(demo)).find(
      (row) => row.email === DEMO_ADMIN_EMAIL,
    );
    expect(demoAdmin).toBeDefined();
    const saraId = sara?.id ?? '';
    const demoAdminId = demoAdmin?.id ?? '';

    const removed = await demo.delete(`/api/admin-access/admins/${saraId}`);
    expect(removed.status).toBe(404);

    const changed = await demo
      .patch(`/api/admin-access/admins/${saraId}/permissions`)
      .send({ permissions: [AdminPermission.VIEW_SALARIES] });
    expect(changed.status).toBe(404);

    const unlinked = await demo
      .post(`/api/admin-access/admins/${saraId}/employee`)
      .send({ employeeId: null });
    expect(unlinked.status).toBe(404);

    const linked = await demo
      .post(`/api/admin-access/admins/${demoAdminId}/employee`)
      .send({ employeeId: saraEmployeeId });
    expect(linked.status).toBe(404);

    const granted = await demo
      .post('/api/admin-access/admins')
      .send({ employeeId: saraEmployeeId, permissions: [] });
    expect(granted.status).toBe(404);

    const realAdmins = await adminRows(real);
    expect(realAdmins.map((row) => row.email).sort()).toEqual(
      [ADMIN.email, SARA.email].sort(),
    );
    expect(
      realAdmins.find((row) => row.email === SARA.email)?.permissions,
    ).toEqual([]);
    expect((await adminRows(demo)).map((row) => row.email)).toEqual([
      DEMO_ADMIN_EMAIL,
    ]);
  });

  it('refuses employee changes that name the other company and keeps the record', async () => {
    const demo = await demoLogin();
    const nadia = employeePayload('nadia.scope@test.local', {
      firstName: 'Nadia',
      position: 'Designer',
    });
    const created = await real.post('/api/employees').send(nadia);
    expect(created.status).toBe(201);
    const nadiaId = created.body.employee._id as string;

    const changed = await demo
      .put(`/api/employees/${nadiaId}`)
      .send({ position: 'Changed', phone: '01099999999' });
    expect(changed.status).toBe(404);

    expect((await demo.delete(`/api/employees/${nadiaId}`)).status).toBe(404);
    expect((await demo.post(`/api/employees/${nadiaId}/invite`)).status).toBe(
      404,
    );
    expect((await demo.get(`/api/employees/${nadiaId}/salary`)).status).toBe(
      404,
    );

    const row = await employeeRow(real, 'Nadia');
    expect(row.position).toBe('Designer');
    expect(row.phone).toBe('01000000000');
    expect(row.employmentStatus).toBe('ACTIVE');
  });

  it('refuses a real employee as the manager of a demo employee', async () => {
    const demo = await demoLogin();
    const directory = (await demo.get('/api/employees/directory'))
      .body as EmployeePage;
    const target = directory.data[0];
    const before = target.managerId ?? null;

    const refused = await demo
      .put(`/api/employees/${target.id}`)
      .send({ managerId: omarEmployeeId });
    expect(refused.status).toBe(400);

    const after = (await demo.get('/api/employees/directory'))
      .body as EmployeePage;
    expect(
      after.data.find((row) => row.id === target.id)?.managerId ?? null,
    ).toBe(before);
  });

  it('still lets a real admin update and read its own employees', async () => {
    const updated = await real
      .put(`/api/employees/${saraEmployeeId}`)
      .send({ position: 'Senior Developer' });
    expect(updated.status).toBe(200);

    const row = await employeeRow(real, 'Sara');
    expect(row.position).toBe('Senior Developer');

    const salary = await real.get(`/api/employees/${saraEmployeeId}/salary`);
    expect(salary.status).toBe(200);
    expect(salary.body.basicSalary).toBe(5000);
    expect(salary.body.netSalary).toBe(5300);
  });

  it('gives a demo session no real payslip, by list or by id', async () => {
    const demo = await demoLogin();
    const created = await real.post('/api/payslips').send({
      employeeId: omarEmployeeId,
      month: 3,
      year: 2026,
      basicSalary: 5000,
      allowances: 0,
      deductions: 0,
    });
    expect(created.status).toBe(201);
    const payslipId = created.body.data._id as string;

    const demoList = (await demo.get('/api/payslips?limit=50')).body;
    expect(
      demoList.data.some((row: { id: string }) => row.id === payslipId),
    ).toBe(false);
    expect(
      demoList.data.every(
        (row: { employee: { email: string } | null }) =>
          !row.employee || row.employee.email.endsWith(DEMO_DOMAIN),
      ),
    ).toBe(true);

    expect((await demo.get(`/api/payslips/${payslipId}`)).status).toBe(404);
    expect((await demo.get(`/api/payslips/${payslipId}/pdf`)).status).toBe(404);
    expect((await demo.get('/api/payslips/export')).status).toBe(200);

    const demoCreate = await demo
      .post('/api/payslips')
      .send({ employeeId: omarEmployeeId, month: 4, year: 2026 });
    expect(demoCreate.status).toBe(404);

    const realList = (await real.get('/api/payslips?limit=50')).body;
    expect(
      realList.data.some((row: { id: string }) => row.id === payslipId),
    ).toBe(true);
  });

  it('keeps real leave rows out of the demo admin list', async () => {
    const demo = await demoLogin();
    const window = leaveWindow(7, 2);
    const leaves = ctx.app.get<Model<LeaveApplication>>(
      getModelToken(LeaveApplication.name),
      { strict: false },
    );
    const requested = await leaves.create({
      employeeId: omarEmployeeId,
      type: 'ANNUAL',
      startDate: new Date(window.start),
      endDate: new Date(window.end),
      reason: 'Family trip',
    });
    const leaveId = String(requested._id);

    const demoLeaves = await demo.get('/api/leave?limit=50');
    expect(demoLeaves.status).toBe(200);
    const demoRows = (demoLeaves.body.data ?? []) as {
      id: string;
      employee: { email: string } | null;
    }[];
    expect(demoRows.some((row) => row.id === leaveId)).toBe(false);
    expect(
      demoRows.every(
        (row) => !row.employee || row.employee.email.endsWith(DEMO_DOMAIN),
      ),
    ).toBe(true);

    const realLeaves = await real.get('/api/leave?limit=50');
    expect(realLeaves.status).toBe(200);
    const realRows = (realLeaves.body.data ?? []) as { id: string }[];
    expect(realRows.some((row) => row.id === leaveId)).toBe(true);
  });

  it('keeps real correction rows out of the demo admin list', async () => {
    const demo = await demoLogin();
    const corrections = ctx.app.get<Model<AttendanceCorrection>>(
      getModelToken(AttendanceCorrection.name),
      { strict: false },
    );
    const requested = await corrections.create({
      employeeId: omarEmployeeId,
      attendanceId: new Types.ObjectId(),
      date: new Date(lastWeekday(3)),
      type: 'MISSING_CHECK_OUT',
      reason: 'I forgot to clock out',
    });
    expect(requested._id).toBeDefined();

    const demoAll = await demo.get('/api/attendance/corrections/all?limit=50');
    expect(demoAll.status).toBe(200);
    const demoRows = (demoAll.body.data ?? []) as {
      employee: { name: string } | null;
    }[];
    expect(
      demoRows.some((row) => row.employee?.name === 'Omar Employee'),
    ).toBe(false);

    const realAll = await real.get('/api/attendance/corrections/all?limit=50');
    expect(realAll.status).toBe(200);
    const realRows = (realAll.body.data ?? []) as {
      employee: { name: string } | null;
    }[];
    expect(
      realRows.some((row) => row.employee?.name === 'Omar Employee'),
    ).toBe(true);
  });

  it('keeps real leave off the demo admin team calendar', async () => {
    const demo = await demoLogin();
    const leaves = ctx.app.get<Model<LeaveApplication>>(
      getModelToken(LeaveApplication.name),
      { strict: false },
    );
    const today = new Date();
    const day = new Date(
      Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()),
    );
    const requested = await leaves.create({
      employeeId: omarEmployeeId,
      type: 'ANNUAL',
      startDate: day,
      endDate: day,
      reason: 'Family trip',
      status: 'APPROVED',
    });
    expect(requested._id).toBeDefined();
    const month = day.toISOString().slice(0, 7);

    // The whole company, and one department: neither may name the other
    // company's employee.
    for (const query of ['', '&department=Engineering']) {
      const calendar = await demo.get(
        `/api/leave/calendar?month=${month}${query}`,
      );
      expect(calendar.status).toBe(200);
      expect(JSON.stringify(calendar.body)).not.toContain('Omar Employee');
    }

    const realCalendar = await real.get(`/api/leave/calendar?month=${month}`);
    expect(realCalendar.status).toBe(200);
    expect(JSON.stringify(realCalendar.body)).toContain('Omar Employee');
  });
});
