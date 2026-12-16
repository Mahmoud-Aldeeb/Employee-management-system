import { getModelToken } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Role } from '../src/common/enums/role.enum.js';
import { DEMO_EMAIL_PATTERN } from '../src/demo/demo.constants.js';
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

describe('Demo and real data', () => {
  let ctx: Awaited<ReturnType<typeof createTestContext>>;
  let real: Awaited<ReturnType<typeof ctx.login>>;
  let demoEmployees: number;

  beforeAll(async () => {
    ctx = await createTestContext({ demoMode: true });
    await ctx.createUser(ADMIN.email, ADMIN.password, Role.ADMIN);
    real = await ctx.login(ADMIN.email, ADMIN.password, 'admin');
    expect((await real.post('/api/employees').send(SARA)).status).toBe(201);
    expect((await real.post('/api/employees').send(OMAR)).status).toBe(201);

    const demo = request.agent(ctx.server);
    const login = await demo.post('/api/demo/login').send({ role: 'admin' });
    expect(login.status).toBe(200);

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
    const demo = request.agent(ctx.server);
    const login = await demo.post('/api/demo/login').send({ role: 'admin' });
    expect(login.status).toBe(200);

    const realList = (await real.get('/api/employees?limit=50'))
      .body as EmployeePage;
    const demoList = (await demo.get('/api/employees?limit=50'))
      .body as EmployeePage;

    expect(realList.total).toBe(2);
    expect(realList.data.map((row) => row.email).sort()).toEqual(
      [SARA.email, OMAR.email].sort(),
    );
    expect(demoList.total).toBe(demoEmployees);
    expect(
      demoList.data.every((row) => row.email.endsWith(DEMO_DOMAIN)),
    ).toBe(true);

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
});
