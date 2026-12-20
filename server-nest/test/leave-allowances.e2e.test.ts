import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Role } from '../src/common/enums/role.enum.js';
import { employeePayload, leaveWindow } from './utils/factories.js';
import { createTestContext } from './utils/test-app.js';

const ADMIN = { email: 'admin@test.local', password: 'Admin#12345' };

const STAFF = employeePayload('staff.allowance@test.local', {
  firstName: 'Staff',
  lastName: 'Member',
});
const OTHER = employeePayload('other.allowance@test.local', {
  firstName: 'Other',
  lastName: 'Member',
});

interface BalanceView {
  year: number;
  entitlement: number;
  carriedIn: number;
  taken: number;
  pending: number;
  remaining: number;
  allowance: { days: number; reason: string; setBy: string } | null;
}

interface AuditRow {
  action: string;
  actorEmail: string;
  targetLabel: string;
  changes: { field: string; to: unknown }[];
}

describe('Leave allowances', () => {
  let ctx: Awaited<ReturnType<typeof createTestContext>>;
  let admin: Awaited<ReturnType<typeof ctx.login>>;
  let staff: Awaited<ReturnType<typeof ctx.login>>;
  let staffId: string;

  const balanceOf = async (agent: typeof admin, id: string) => {
    const res = await agent.get(`/api/leave/allowances/${id}`);
    expect(res.status).toBe(200);
    return res.body as BalanceView;
  };

  const fix = (days: number, reason = 'Long service') =>
    admin.put(`/api/leave/allowances/${staffId}`).send({ days, reason });

  const book = (workingDays: number) => {
    const window = leaveWindow(3, workingDays);
    return staff.post('/api/leave').send({
      type: 'ANNUAL',
      startDate: window.start,
      endDate: window.end,
      reason: 'Allowance test',
    });
  };

  const auditRows = async () => {
    const res = await admin.get('/api/audit-logs');
    expect(res.status).toBe(200);
    return res.body.data as AuditRow[];
  };

  beforeAll(async () => {
    ctx = await createTestContext();
    await ctx.createUser(ADMIN.email, ADMIN.password, Role.ADMIN);
    admin = await ctx.login(ADMIN.email, ADMIN.password, 'admin');

    const created = await admin.post('/api/employees').send(STAFF);
    expect(created.status).toBe(201);
    staffId = created.body.employee._id as string;
    await admin.post('/api/employees').send(OTHER);

    staff = await ctx.login(STAFF.email, STAFF.password, 'employee');
  });

  afterAll(async () => {
    await ctx?.close();
  });

  it('shows the computed entitlement with no allowance fixed', async () => {
    const balance = await balanceOf(admin, staffId);

    expect(balance.entitlement).toBe(15);
    expect(balance.remaining).toBe(15);
    expect(balance.allowance).toBeNull();
  });

  it('replaces the year with the days an admin sets, it does not add them', async () => {
    const res = await fix(30);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      entitlement: 30,
      carriedIn: 0,
      taken: 0,
      pending: 0,
      remaining: 30,
    });
    expect(res.body.allowance).toMatchObject({
      days: 30,
      reason: 'Long service',
      setBy: ADMIN.email,
    });
  });

  it('records the set and what it was', async () => {
    const entry = (await auditRows()).find(
      (row) => row.action === 'LEAVE_ALLOWANCE_SET',
    );

    expect(entry).toBeDefined();
    expect(entry?.actorEmail).toBe(ADMIN.email);
    expect(entry?.targetLabel).toBe('Staff Member');
    expect(
      entry?.changes.map((change) => [change.field, change.to]),
    ).toEqual(
      expect.arrayContaining([
        ['year', 2026],
        ['days', 30],
        ['reason', 'Long service'],
      ]),
    );
  });

  it('holds the employee to the days set, not the computed number', async () => {
    expect((await fix(2)).status).toBe(200);

    const tooMany = await book(3);

    expect(tooMany.status).toBe(400);
    expect(tooMany.body.error).toBe(
      'Not enough leave balance in 2026: requested 3 working days, 2 available',
    );
  });

  it('lets the employee book inside the days set and keeps them on the balance', async () => {
    expect((await fix(30)).status).toBe(200);

    expect((await book(3)).status).toBe(201);

    const balance = await balanceOf(admin, staffId);
    expect(balance).toMatchObject({
      entitlement: 30,
      pending: 3,
      remaining: 27,
      allowance: { days: 30 },
    });
  });

  it('goes back to the computed number when the allowance is cleared', async () => {
    const cleared = await admin.delete(`/api/leave/allowances/${staffId}`);

    expect(cleared.status).toBe(200);
    expect(cleared.body).toMatchObject({
      entitlement: 15,
      pending: 3,
      remaining: 12,
      allowance: null,
    });

    const entry = (await auditRows()).find(
      (row) => row.action === 'LEAVE_ALLOWANCE_CLEARED',
    );
    expect(entry?.targetLabel).toBe('Staff Member');

    const again = await admin.delete(`/api/leave/allowances/${staffId}`);
    expect(again.status).toBe(200);
    expect(again.body.allowance).toBeNull();
  });

  it('keeps employees away from other people’s allowances', async () => {
    const own = await staff.get('/api/leave/allowances/me');
    expect(own.status).toBe(403);

    const set = await staff
      .put(`/api/leave/allowances/${staffId}`)
      .send({ days: 40, reason: 'Mine' });
    expect(set.status).toBe(403);

    const cleared = await staff.delete(`/api/leave/allowances/${staffId}`);
    expect(cleared.status).toBe(403);
  });

  it('wants a number of days that fits the year and a reason', async () => {
    expect((await fix(61)).status).toBe(400);
    expect((await fix(-1)).status).toBe(400);
    expect((await fix(20, '')).status).toBe(400);
    expect((await fix(20, '   ')).status).toBe(400);
  });
});
