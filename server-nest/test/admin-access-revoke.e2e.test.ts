import { BadRequestException } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AdminAccessService } from '../src/admin-access/admin-access.service.js';
import type { JwtPayload } from '../src/auth/strategies/jwt.strategy.js';
import { AdminPermission } from '../src/common/enums/admin-permission.enum.js';
import { Role } from '../src/common/enums/role.enum.js';
import { UsersService } from '../src/users/users.service.js';
import { employeePayload } from './utils/factories.js';
import { createTestContext } from './utils/test-app.js';

const OWNER = { email: 'owner@test.local', password: 'Owner#12345' };
const SECOND = { email: 'second@test.local', password: 'Second#12345' };
const AMAL = employeePayload('amal@test.local', {
  firstName: 'Amal',
  lastName: 'Hassan',
});

const ALL = [
  AdminPermission.VIEW_SALARIES,
  AdminPermission.RUN_PAYROLL,
  AdminPermission.EDIT_SETTINGS,
];

interface AdminRow {
  id: string;
  email: string;
  isOwnerAdmin: boolean;
  permissions: AdminPermission[];
}

describe('Removing admin access', () => {
  let ctx: Awaited<ReturnType<typeof createTestContext>>;
  let owner: Awaited<ReturnType<typeof ctx.login>>;
  let second: Awaited<ReturnType<typeof ctx.login>>;
  let amal: Awaited<ReturnType<typeof ctx.login>>;
  let amalId: string;
  let amalAccountId: string;
  let secondId: string;
  let ownerId: string;

  beforeAll(async () => {
    ctx = await createTestContext();
    await ctx.createUser(OWNER.email, OWNER.password, Role.ADMIN);
    await ctx.createUser(SECOND.email, SECOND.password, Role.ADMIN, {
      isOwnerAdmin: false,
      permissions: ALL,
    });

    owner = await ctx.login(OWNER.email, OWNER.password, 'admin');
    second = await ctx.login(SECOND.email, SECOND.password, 'admin');

    const created = await owner.post('/api/employees').send(AMAL);
    amalId = created.body.employee._id;

    const granted = await owner
      .post('/api/admin-access/admins')
      .send({ employeeId: amalId, permissions: ALL });
    expect(granted.status).toBe(201);

    amal = await ctx.login(AMAL.email, AMAL.password, 'admin');

    const list = await owner.get('/api/admin-access/admins');
    const rows = list.body.data as AdminRow[];
    amalAccountId = rows.find((row) => row.email === AMAL.email)!.id;
    secondId = rows.find((row) => row.email === SECOND.email)!.id;
    ownerId = rows.find((row) => row.isOwnerAdmin)!.id;
  });

  afterAll(async () => {
    await ctx?.close();
  });

  it('refuses to take admin access away from the owner admin', async () => {
    const res = await owner.delete(`/api/admin-access/admins/${ownerId}`);

    expect(res.status).toBe(400);

    const session = await owner.get('/api/auth/session');
    expect(session.body.user.role).toBe(Role.ADMIN);
    expect(session.body.user.isOwnerAdmin).toBe(true);
    expect(session.body.user.permissions).toEqual(ALL);

    const list = await owner.get('/api/admin-access/admins');
    expect(
      (list.body.data as AdminRow[]).find((row) => row.id === ownerId),
    ).toMatchObject({ isOwnerAdmin: true, permissions: ALL });
  });

  it('lets only the owner admin remove admin access', async () => {
    const res = await second.delete(
      `/api/admin-access/admins/${amalAccountId}`,
    );

    expect(res.status).toBe(403);

    const session = await amal.get('/api/auth/session');
    expect(session.body.user.role).toBe(Role.ADMIN);
  });

  it('turns an admin back into a normal employee and keeps the account', async () => {
    const res = await owner.delete(`/api/admin-access/admins/${amalAccountId}`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true });

    // The row is gone from the admin list because the account is no longer an
    // admin, and the account itself is still there.
    const list = await owner.get('/api/admin-access/admins');
    const emails = (list.body.data as AdminRow[]).map((row) => row.email);
    expect(emails).not.toContain(AMAL.email);
    expect(emails).toEqual(expect.arrayContaining([OWNER.email, SECOND.email]));

    // The session it already had now reads as an employee, without signing in
    // again, because the account is read on every request.
    const session = await amal.get('/api/auth/session');
    expect(session.body.user.role).toBe(Role.EMPLOYEE);
    expect(session.body.user.permissions).toEqual([]);
    expect(session.body.user.isOwnerAdmin).toBe(false);

    // The admin area is closed to it.
    expect((await amal.get('/api/employees')).status).toBe(403);
    expect((await amal.get('/api/admin-access/admins')).status).toBe(403);
    expect((await amal.get('/api/audit-logs')).status).toBe(403);

    // The employee side is open to it, with the same employee record.
    const profile = await amal.get('/api/profile');
    expect(profile.status).toBe(200);
    expect(profile.body.firstName).toBe('Amal');
    expect(profile.body.lastName).toBe('Hassan');

    const dashboard = await amal.get('/api/dashboard');
    expect(dashboard.status).toBe(200);
    expect(dashboard.body.role).toBe(Role.EMPLOYEE);

    const checkIn = await amal
      .post('/api/attendance')
      .send({ direction: 'CHECK_IN' });
    expect(checkIn.status).toBe(200);
    expect(checkIn.body.type).toBe('CHECK_IN');

    // Same password, same account: signing in again works and lands on the
    // employee role.
    const again = await ctx.login(AMAL.email, AMAL.password);
    const againSession = await again.get('/api/auth/session');
    expect(againSession.body.user).toMatchObject({
      email: AMAL.email,
      role: Role.EMPLOYEE,
      permissions: [],
      isOwnerAdmin: false,
    });

    // The employee record is untouched, and its account role reads as an
    // employee again.
    const directory = await owner.get('/api/employees/directory');
    const record = (
      directory.body.data as Array<{ id: string; role: string }>
    ).find((entry) => entry.id === amalId);
    expect(record).toMatchObject({
      firstName: 'Amal',
      lastName: 'Hassan',
      position: 'Developer',
      role: Role.EMPLOYEE,
    });
  });

  it('writes who took the access away and from whom', async () => {
    const res = await owner.get('/api/audit-logs?action=ADMIN_ACCESS_REVOKED');

    expect(res.status).toBe(200);
    const entry = res.body.data[0];
    expect(entry).toMatchObject({
      action: 'ADMIN_ACCESS_REVOKED',
      actorEmail: OWNER.email,
      targetId: amalAccountId,
      targetLabel: AMAL.email,
    });

    const changes = entry.changes as Array<{ field: string; to: unknown }>;
    expect(changes).toEqual(
      expect.arrayContaining([
        { field: 'role', from: Role.ADMIN, to: Role.EMPLOYEE },
        expect.objectContaining({ field: 'permissions', to: 'none' }),
        expect.objectContaining({
          field: 'account',
          to: expect.stringContaining('employee account'),
        }),
      ]),
    );
  });

  it('refuses to remove the only admin left, so the company keeps an admin', async () => {
    // The owner flag always belongs to an admin that cannot be removed, so this
    // guard only matters for data with no owner flag left. Simulate that by
    // dropping the owner's admin role, which leaves the second admin alone.
    const users = ctx.app.get(UsersService);
    await users.updateById(ownerId, { role: Role.EMPLOYEE });

    const service = ctx.app.get(AdminAccessService);
    const actor: JwtPayload = {
      id: 'legacy-owner',
      email: OWNER.email,
      role: Role.ADMIN,
      permissions: ALL,
      isOwnerAdmin: true,
      employeeId: null,
    };

    await expect(service.revoke(secondId, actor)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(service.revoke(secondId, actor)).rejects.toThrow(
      /last admin/i,
    );

    const session = await second.get('/api/auth/session');
    expect(session.body.user.role).toBe(Role.ADMIN);
    expect(session.body.user.permissions).toEqual(ALL);
  });
});
