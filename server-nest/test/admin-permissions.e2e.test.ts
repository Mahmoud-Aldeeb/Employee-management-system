import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AdminPermission } from '../src/common/enums/admin-permission.enum.js';
import { Role } from '../src/common/enums/role.enum.js';
import { employeePayload } from './utils/factories.js';
import { createTestContext } from './utils/test-app.js';

const OWNER = { email: 'owner@test.local', password: 'Owner#12345' };
const LIMITED = { email: 'limited@test.local', password: 'Limited#12345' };
const PAYROLL = { email: 'payroll@test.local', password: 'Payroll#12345' };
const VIEWER = { email: 'viewer@test.local', password: 'Viewer#12345' };
const AMAL = employeePayload('amal@test.local', { firstName: 'Amal' });
const TAREK = employeePayload('tarek@test.local', {
  firstName: 'Tarek',
  canCheckInAnywhere: true,
});

const ALL = [
  AdminPermission.VIEW_SALARIES,
  AdminPermission.RUN_PAYROLL,
  AdminPermission.EDIT_SETTINGS,
];

describe('Admin permissions', () => {
  let ctx: Awaited<ReturnType<typeof createTestContext>>;
  let owner: Awaited<ReturnType<typeof ctx.login>>;
  let limited: Awaited<ReturnType<typeof ctx.login>>;
  let payroll: Awaited<ReturnType<typeof ctx.login>>;
  let viewer: Awaited<ReturnType<typeof ctx.login>>;
  let amalId: string;
  let limitedId: string;
  let ownerId: string;

  beforeAll(async () => {
    ctx = await createTestContext();
    await ctx.createUser(OWNER.email, OWNER.password, Role.ADMIN);
    await ctx.createUser(LIMITED.email, LIMITED.password, Role.ADMIN, {
      isOwnerAdmin: false,
      permissions: [],
    });
    await ctx.createUser(PAYROLL.email, PAYROLL.password, Role.ADMIN, {
      isOwnerAdmin: false,
      permissions: [AdminPermission.RUN_PAYROLL],
    });
    await ctx.createUser(VIEWER.email, VIEWER.password, Role.ADMIN, {
      isOwnerAdmin: false,
      permissions: [
        AdminPermission.VIEW_SALARIES,
        AdminPermission.EDIT_SETTINGS,
      ],
    });

    owner = await ctx.login(OWNER.email, OWNER.password, 'admin');
    limited = await ctx.login(LIMITED.email, LIMITED.password, 'admin');
    payroll = await ctx.login(PAYROLL.email, PAYROLL.password, 'admin');
    viewer = await ctx.login(VIEWER.email, VIEWER.password, 'admin');

    const created = await owner.post('/api/employees').send(AMAL);
    amalId = created.body.employee._id;
  });

  afterAll(async () => {
    await ctx?.close();
  });

  it('gives the owner every permission and a second admin only what it is granted', async () => {
    const ownerSession = await owner.get('/api/auth/session');
    expect(ownerSession.body.user.isOwnerAdmin).toBe(true);
    expect(ownerSession.body.user.permissions).toEqual(ALL);

    const limitedSession = await limited.get('/api/auth/session');
    expect(limitedSession.body.user.isOwnerAdmin).toBe(false);
    expect(limitedSession.body.user.permissions).toEqual([]);

    const viewerSession = await viewer.get('/api/auth/session');
    expect(viewerSession.body.user.permissions).toEqual([
      AdminPermission.VIEW_SALARIES,
      AdminPermission.EDIT_SETTINGS,
    ]);
  });

  it('hides the salary fields of the employee list without the permission', async () => {
    const hidden = await limited.get('/api/employees');
    expect(hidden.status).toBe(200);
    expect(hidden.body.data.length).toBeGreaterThan(0);
    expect(hidden.body.data[0].basicSalary).toBeUndefined();
    expect(hidden.body.data[0].allowances).toBeUndefined();

    const shown = await viewer.get('/api/employees?limit=50');
    const amalRow = (shown.body.data as Array<{ email: string }>).find(
      (employee) => employee.email === AMAL.email,
    );
    expect(amalRow).toMatchObject({ basicSalary: 5000 });
  });

  it('refuses the salary endpoint without the permission', async () => {
    const denied = await limited.get(`/api/employees/${amalId}/salary`);
    expect(denied.status).toBe(403);

    const allowed = await viewer.get(`/api/employees/${amalId}/salary`);
    expect(allowed.status).toBe(200);
    expect(allowed.body.netSalary).toBe(5300);
  });

  it('refuses to write a salary without the permission', async () => {
    const denied = await limited
      .put(`/api/employees/${amalId}`)
      .send({ basicSalary: 9000 });
    expect(denied.status).toBe(403);

    const deniedCreate = await limited
      .post('/api/employees')
      .send(employeePayload('nadia@test.local'));
    expect(deniedCreate.status).toBe(403);

    const withoutSalary = await limited.post('/api/employees').send(
      employeePayload('omar@test.local', {
        basicSalary: 0,
        allowances: 0,
        deductions: 0,
      }),
    );
    expect(withoutSalary.status).toBe(201);
  });

  it('runs payroll only with the run payroll permission', async () => {
    const body = {
      employeeId: amalId,
      month: 12,
      year: 2026,
      basicSalary: 5000,
      allowances: 0,
      deductions: 0,
    };

    expect((await limited.post('/api/payslips').send(body)).status).toBe(403);
    expect((await viewer.post('/api/payslips').send(body)).status).toBe(403);

    const created = await payroll.post('/api/payslips').send(body);
    expect(created.status).toBe(201);
    expect(created.body.data.netSalary).toBe(5000);
  });

  it('keeps the payslip list of every employee behind the view salaries permission', async () => {
    expect((await limited.get('/api/payslips')).status).toBe(403);

    const all = await viewer.get('/api/payslips');
    expect(all.status).toBe(200);
    expect(all.body.data.length).toBeGreaterThan(0);
  });

  it('keeps company settings behind the edit settings permission', async () => {
    const workplace = {
      name: 'Head office',
      latitude: 30.0444,
      longitude: 31.2357,
      radiusMeters: 150,
    };

    expect(
      (await limited.post('/api/workplaces').send(workplace)).status,
    ).toBe(403);

    const created = await viewer.post('/api/workplaces').send(workplace);
    expect(created.status).toBe(201);
  });

  it('drops the payroll total from the admin dashboard without the permission', async () => {
    const hidden = await limited.get('/api/dashboard');
    expect(hidden.status).toBe(200);
    expect(hidden.body.monthlyPayroll).toBeNull();

    const shown = await viewer.get('/api/dashboard');
    expect(shown.body.monthlyPayroll).toBe(5300);
  });

  it('lets only the owner admin manage admin access', async () => {
    expect((await limited.get('/api/admin-access/admins')).status).toBe(403);

    const list = await owner.get('/api/admin-access/admins');
    expect(list.status).toBe(200);

    const rows = list.body.data as Array<{
      id: string;
      email: string;
      isOwnerAdmin: boolean;
      permissions: AdminPermission[];
    }>;
    limitedId = rows.find((row) => row.email === LIMITED.email)!.id;
    ownerId = rows.find((row) => row.isOwnerAdmin)!.id;
    expect(rows.find((row) => row.id === limitedId)!.permissions).toEqual([]);
  });

  it('applies a permission change on the next request, without signing in again', async () => {
    const before = await limited.get('/api/employees');
    expect(before.body.data[0].basicSalary).toBeUndefined();

    const changed = await owner
      .patch(`/api/admin-access/admins/${limitedId}/permissions`)
      .send({ permissions: [AdminPermission.VIEW_SALARIES] });
    expect(changed.status).toBe(200);

    const after = await limited.get('/api/employees?limit=50');
    const amalRow = (after.body.data as Array<{ email: string }>).find(
      (employee) => employee.email === AMAL.email,
    );
    expect(amalRow).toMatchObject({ basicSalary: 5000 });
  });

  it('never takes a permission away from the owner admin', async () => {
    const res = await owner
      .patch(`/api/admin-access/admins/${ownerId}/permissions`)
      .send({ permissions: [] });

    expect(res.status).toBe(400);
  });

  it('gives an existing employee admin access with the ticked permissions', async () => {
    const granted = await owner
      .post('/api/admin-access/admins')
      .send({ employeeId: amalId, permissions: [AdminPermission.EDIT_SETTINGS] });
    expect(granted.status).toBe(201);

    const amal = await ctx.login(AMAL.email, AMAL.password, 'admin');
    const session = await amal.get('/api/auth/session');
    expect(session.body.user.role).toBe(Role.ADMIN);
    expect(session.body.user.permissions).toEqual([
      AdminPermission.EDIT_SETTINGS,
    ]);
    expect(session.body.user.employeeId).toBeNull();

    // The account is an admin now but still an employee: its own salary stays
    // behind the permission it was not granted.
    const denied = await amal.get(`/api/employees/${amalId}/salary`);
    expect(denied.status).toBe(403);
  });

  it('links an admin account to an employee record so it also works as an employee', async () => {
    const created = await owner.post('/api/employees').send(TAREK);
    const tarekId = created.body.employee._id;

    const taken = await owner
      .post(`/api/admin-access/admins/${limitedId}/employee`)
      .send({ employeeId: amalId });
    expect(taken.status).toBe(400);

    const linked = await owner
      .post(`/api/admin-access/admins/${limitedId}/employee`)
      .send({ employeeId: tarekId });
    expect(linked.status).toBe(200);

    const profile = await limited.get('/api/profile');
    expect(profile.body.firstName).toBe('Tarek');

    const checkIn = await limited
      .post('/api/attendance')
      .send({ direction: 'CHECK_IN' });
    expect(checkIn.status).toBe(200);
    expect(checkIn.body.type).toBe('CHECK_IN');

    const unlinked = await owner
      .post(`/api/admin-access/admins/${limitedId}/employee`)
      .send({ employeeId: null });
    expect(unlinked.status).toBe(200);

    const after = await limited.get('/api/profile');
    expect(after.body.firstName).toBe('Admin');
  });
});
