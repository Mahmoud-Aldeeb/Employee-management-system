import { getModelToken } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AdminPermission } from '../src/common/enums/admin-permission.enum.js';
import { Role } from '../src/common/enums/role.enum.js';
import {
  DEMO_ADMIN_EMAIL,
  DEMO_EMAIL_PATTERN,
} from '../src/demo/demo.constants.js';
import { Employee } from '../src/employees/schemas/employee.schema.js';
import { employeePayload } from './utils/factories.js';
import { createTestContext } from './utils/test-app.js';

const ADMIN = { email: 'admin@test.local', password: 'Admin#12345' };
const DEMO_DOMAIN = '@demo.example.com';
const SARA = employeePayload('sara.scope@test.local', { firstName: 'Sara' });
const OMAR = employeePayload('omar.scope@test.local', {
  firstName: 'Omar',
  department: 'Sales',
});

interface EmployeePage {
  total: number;
  data: { email: string }[];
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
  let demoEmployees: number;

  async function demoLogin() {
    const agent = request.agent(ctx.server);
    const login = await agent.post('/api/demo/login').send({ role: 'admin' });
    expect(login.status).toBe(200);
    return agent;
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
    expect((await real.post('/api/employees').send(OMAR)).status).toBe(201);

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
});
