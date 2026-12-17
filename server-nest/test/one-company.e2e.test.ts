import { getModelToken } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CompanySettings } from '../src/company-settings/schemas/company-settings.schema.js';
import { Role } from '../src/common/enums/role.enum.js';
import { DEMO_ADMIN_EMAIL } from '../src/demo/demo.constants.js';
import { DemoService } from '../src/demo/demo.service.js';
import { Employee } from '../src/employees/schemas/employee.schema.js';
import { employeePayload } from './utils/factories.js';
import { createTestContext } from './utils/test-app.js';

const ADMIN = { email: 'admin@test.local', password: 'Admin#12345' };

interface EmployeeRow {
  id: string;
  email: string;
  firstName: string;
}

interface EmployeePage {
  total: number;
  data: EmployeeRow[];
}

describe('One company', () => {
  let ctx: Awaited<ReturnType<typeof createTestContext>>;
  let owner: Awaited<ReturnType<typeof ctx.login>>;

  const demoLogin = async (role: 'admin' | 'employee' = 'admin') => {
    const agent = request.agent(ctx.server);
    const res = await agent.post('/api/demo/login').send({ role });
    expect(res.status).toBe(200);
    return agent;
  };

  const employeesOf = async (agent: Awaited<ReturnType<typeof ctx.login>>) =>
    (await agent.get('/api/employees?limit=50')).body as EmployeePage;

  beforeAll(async () => {
    ctx = await createTestContext({ demoMode: true });
    await ctx.createUser(ADMIN.email, ADMIN.password, Role.ADMIN);
    owner = await ctx.login(ADMIN.email, ADMIN.password, 'admin');

    // A visitor arrives and the sample data goes in.
    await demoLogin();
  });

  afterAll(async () => {
    await ctx?.close();
  });

  it('shows the owner and a demo visitor the same employees', async () => {
    const demo = await demoLogin();

    const ownerPage = await employeesOf(owner);
    const demoPage = await employeesOf(demo);

    expect(demoPage.total).toBe(ownerPage.total);
    expect(demoPage.data.map((row) => row.email).sort()).toEqual(
      ownerPage.data.map((row) => row.email).sort(),
    );
    expect(ownerPage.data).toHaveLength(12);
    expect(ownerPage.data.some((row) => row.firstName === 'Salma')).toBe(true);
  });

  it('builds the dashboard and the analytics from that one set of people', async () => {
    const demo = await demoLogin();

    const ownerDashboard = (await owner.get('/api/dashboard')).body;
    const demoDashboard = (await demo.get('/api/dashboard')).body;

    expect(demoDashboard.totalEmployees).toBe(ownerDashboard.totalEmployees);
    expect(demoDashboard.pendingLeaves).toBe(ownerDashboard.pendingLeaves);
    expect(demoDashboard.pendingLeaves).toBeGreaterThan(0);

    const ownerAnalytics = (await owner.get('/api/analytics')).body;
    const demoAnalytics = (await demo.get('/api/analytics')).body;

    expect(demoAnalytics.data.summary.totalActiveEmployees).toBe(
      ownerAnalytics.data.summary.totalActiveEmployees,
    );
    expect(ownerAnalytics.data.summary.totalActiveEmployees).toBe(12);
  });

  it('keeps one set of settings and one set of locations', async () => {
    const demo = await demoLogin();

    const ownerSettings = (await owner.get('/api/company-settings')).body;
    const demoSettings = (await demo.get('/api/company-settings')).body;
    expect(demoSettings).toEqual(ownerSettings);

    expect((await owner.get('/api/workplaces')).body).toEqual(
      (await demo.get('/api/workplaces')).body,
    );
    expect((await owner.get('/api/holidays')).body).toEqual(
      (await demo.get('/api/holidays')).body,
    );

    const settings = ctx.app.get<Model<CompanySettings>>(
      getModelToken(CompanySettings.name),
      { strict: false },
    );
    expect(await settings.countDocuments({})).toBe(1);
  });

  it('gives the demo admin the admin accounts of the company, its own included', async () => {
    const demo = await demoLogin();

    const rows = (await demo.get('/api/admin-access/admins')).body.data as {
      email: string;
    }[];

    expect(rows.map((row) => row.email).sort()).toEqual(
      [ADMIN.email, DEMO_ADMIN_EMAIL].sort(),
    );
  });

  it('rebuilds the data of that company and keeps the owner signed in', async () => {
    const demo = await demoLogin();
    const added = await demo
      .post('/api/employees')
      .send(employeePayload('visitor.hire@test.local', { firstName: 'Nadia' }));
    expect(added.status).toBe(201);
    expect((await employeesOf(owner)).total).toBe(13);

    await ctx.app.get(DemoService).rebuild();

    const after = await employeesOf(owner);
    expect(after.total).toBe(12);
    expect(
      after.data.some((row) => row.email === 'visitor.hire@test.local'),
    ).toBe(false);

    // The owner's own account still works, with its own password.
    const again = await ctx.login(ADMIN.email, ADMIN.password, 'admin');
    expect((await employeesOf(again)).total).toBe(12);

    const employees = ctx.app.get<Model<Employee>>(
      getModelToken(Employee.name),
      { strict: false },
    );
    expect(await employees.countDocuments({})).toBe(12);
  });
});
