import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DEPARTMENTS } from '../src/common/constants/departments.js';
import { AdminPermission } from '../src/common/enums/admin-permission.enum.js';
import { Role } from '../src/common/enums/role.enum.js';
import { cairoDay } from '../src/common/utils/cairo-time.js';
import { employeePayload } from './utils/factories.js';
import { createTestContext } from './utils/test-app.js';

const OWNER = { email: 'owner@test.local', password: 'Owner#12345' };
const LIMITED = { email: 'limited@test.local', password: 'Limited#12345' };
const SETTINGS_ADMIN = { email: 'settings@test.local', password: 'Setting#12345' };
const STAFF = employeePayload('staff.settings@test.local', {
  firstName: 'Staff',
  lastName: 'Member',
});

const DAY_MS = 86_400_000;

interface SettingsBody {
  companyName: string;
  currency: string;
  workdayStart: string;
  workdayEnd: string;
  lateGraceMinutes: number;
  weekendDays: number[];
  departments: string[];
}

const body = (overrides: Partial<SettingsBody> = {}): SettingsBody => ({
  companyName: 'Northwind Trading',
  currency: 'EGP',
  workdayStart: '09:00',
  workdayEnd: '17:00',
  lateGraceMinutes: 0,
  weekendDays: [5, 6],
  departments: ['Engineering', 'Design'],
  ...overrides,
});

function futureWorkingDay(minDaysAhead: number, weekday: number) {
  const cursor = new Date(cairoDay().getTime() + minDaysAhead * DAY_MS);
  while (cursor.getUTCDay() !== weekday) {
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return cursor;
}

/** The nth most recent day that is not a Friday or Saturday. */
function pastWorkday(back: number) {
  const cursor = new Date(cairoDay());
  let found = 0;
  while (found < back) {
    cursor.setUTCDate(cursor.getUTCDate() - 1);
    if (![5, 6].includes(cursor.getUTCDay())) found += 1;
  }
  return cursor.toISOString().slice(0, 10);
}

describe('Company settings', () => {
  let ctx: Awaited<ReturnType<typeof createTestContext>>;
  let owner: Awaited<ReturnType<typeof ctx.login>>;
  let limited: Awaited<ReturnType<typeof ctx.login>>;
  let settingsAdmin: Awaited<ReturnType<typeof ctx.login>>;
  let staff: Awaited<ReturnType<typeof ctx.login>>;

  const save = (agent: typeof owner, overrides: Partial<SettingsBody> = {}) =>
    agent.put('/api/company-settings').send(body(overrides));

  beforeAll(async () => {
    ctx = await createTestContext();
    await ctx.createUser(OWNER.email, OWNER.password, Role.ADMIN);
    await ctx.createUser(LIMITED.email, LIMITED.password, Role.ADMIN, {
      isOwnerAdmin: false,
      permissions: [],
    });
    await ctx.createUser(SETTINGS_ADMIN.email, SETTINGS_ADMIN.password, Role.ADMIN, {
      isOwnerAdmin: false,
      permissions: [AdminPermission.EDIT_SETTINGS],
    });

    owner = await ctx.login(OWNER.email, OWNER.password, 'admin');
    limited = await ctx.login(LIMITED.email, LIMITED.password, 'admin');
    settingsAdmin = await ctx.login(SETTINGS_ADMIN.email, SETTINGS_ADMIN.password, 'admin');

    const created = await owner.post('/api/employees').send(STAFF);
    expect(created.status).toBe(201);
    staff = await ctx.login(STAFF.email, STAFF.password, 'employee');
  });

  afterAll(async () => {
    await ctx?.close();
  });

  it('serves the settings the app shipped with', async () => {
    const res = await owner.get('/api/company-settings');

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      companyName: 'My Company',
      currency: 'EGP',
      workdayStart: '09:00',
      workdayEnd: '17:00',
      lateGraceMinutes: 0,
      weekendDays: [5, 6],
    });
    expect(res.body.departments).toEqual([...DEPARTMENTS]);
  });

  it('lets employees read the settings too', async () => {
    const res = await staff.get('/api/company-settings');

    expect(res.status).toBe(200);
    expect(res.body.departments).toContain('Engineering');
  });

  it('refuses an admin without the edit settings permission', async () => {
    const res = await save(limited, { companyName: 'Not Mine' });

    expect(res.status).toBe(403);
    expect((await owner.get('/api/company-settings')).body.companyName).toBe(
      'My Company',
    );
  });

  it('saves what an admin with the permission sends and audits it', async () => {
    const res = await save(settingsAdmin, {
      companyName: '  Northwind   Trading ',
      currency: ' usd ',
      workdayStart: '08:30',
      workdayEnd: '16:30',
      lateGraceMinutes: 10,
      departments: ['Engineering', 'Design', 'Sales'],
    });

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      companyName: 'Northwind Trading',
      currency: 'USD',
      workdayStart: '08:30',
      workdayEnd: '16:30',
      lateGraceMinutes: 10,
      departments: ['Engineering', 'Design', 'Sales'],
    });

    const read = await staff.get('/api/company-settings');
    expect(read.body.companyName).toBe('Northwind Trading');

    const audit = await owner.get('/api/audit-logs');
    const entry = audit.body.data.find(
      (row: { action: string }) => row.action === 'COMPANY_SETTINGS_UPDATED',
    );
    expect(entry).toBeDefined();
    expect(entry.actorEmail).toBe(SETTINGS_ADMIN.email);
    expect(entry.targetLabel).toBe('Northwind Trading');
    expect(entry.changes.map((change: { field: string }) => change.field)).toEqual(
      expect.arrayContaining(['companyName', 'workdayStart', 'lateGraceMinutes']),
    );
  });

  it('rejects settings that do not make sense', async () => {
    const cases: Array<[Partial<SettingsBody>, string]> = [
      [{ workdayStart: '17:00', workdayEnd: '09:00' }, 'start before it ends'],
      [{ weekendDays: [0, 1, 2, 3, 4, 5, 6] }, 'at least one working day'],
      [{ departments: ['Design', ' design '] }, 'listed twice'],
      [{ departments: ['Design', '  '] }, 'cannot be empty'],
      [{ departments: [] }, 'Add at least one department'],
      [{ companyName: '   ' }, 'Enter the company name'],
      [{ currency: 'Euros' }, 'three-letter code like EGP'],
    ];

    for (const [overrides, message] of cases) {
      const res = await save(owner, overrides);
      expect(res.status, JSON.stringify(overrides)).toBe(400);
      expect(res.body.error).toContain(message);
    }

    const unchanged = await owner.get('/api/company-settings');
    expect(unchanged.body.departments).toEqual([
      'Engineering',
      'Design',
      'Sales',
    ]);
  });

  it('counts leave days with the weekend days in the settings', async () => {
    expect((await save(owner, { weekendDays: [0] })).status).toBe(200);

    const start = futureWorkingDay(3, 3);
    const end = new Date(start.getTime() + 4 * DAY_MS);

    const created = await staff.post('/api/leave').send({
      type: 'SICK',
      startDate: start.toISOString().slice(0, 10),
      endDate: end.toISOString().slice(0, 10),
      reason: 'Flu',
    });
    expect(created.status).toBe(201);

    const list = await staff.get('/api/leave');
    expect(list.body.data[0].days).toBe(4);
  });

  it('treats only Sunday as a weekend for corrections', async () => {
    expect((await save(owner, { weekendDays: [0] })).status).toBe(200);

    const sunday = (() => {
      const cursor = new Date(cairoDay());
      do {
        cursor.setUTCDate(cursor.getUTCDate() - 1);
      } while (cursor.getUTCDay() !== 0);
      return cursor.toISOString().slice(0, 10);
    })();

    const res = await staff.post('/api/attendance/corrections').send({
      type: 'MISSING_CHECK_IN',
      date: sunday,
      checkIn: '09:00',
      checkOut: '17:00',
      reason: 'Forgot to clock in',
    });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('This day is a weekend');
  });

  it('marks a check-in late only after the start and grace in the settings', async () => {
    expect(
      (
        await save(owner, {
          weekendDays: [5, 6],
          workdayStart: '10:00',
          workdayEnd: '18:00',
          lateGraceMinutes: 15,
        })
      ).status,
    ).toBe(200);

    const onTime = await staff.post('/api/attendance/corrections').send({
      type: 'MISSING_CHECK_IN',
      date: pastWorkday(1),
      checkIn: '10:10',
      checkOut: '18:00',
      reason: 'Forgot to clock in',
    });
    expect(onTime.status).toBe(201);
    const onTimeDecided = await owner
      .patch(`/api/attendance/corrections/${onTime.body.data.id}`)
      .send({ status: 'APPROVED' });
    expect(onTimeDecided.status).toBe(200);
    expect(onTimeDecided.body.data.applied.status).toBe('PRESENT');

    const late = await staff.post('/api/attendance/corrections').send({
      type: 'MISSING_CHECK_IN',
      date: pastWorkday(2),
      checkIn: '10:20',
      checkOut: '18:00',
      reason: 'Forgot to clock in',
    });
    expect(late.status).toBe(201);
    const lateDecided = await owner
      .patch(`/api/attendance/corrections/${late.body.data.id}`)
      .send({ status: 'APPROVED' });
    expect(lateDecided.status).toBe(200);
    expect(lateDecided.body.data.applied.status).toBe('LATE');
  });

  it('keeps the employee form inside the departments in the settings', async () => {
    expect(
      (await save(owner, { departments: ['Engineering', 'Design'] })).status,
    ).toBe(200);

    const refused = await owner.post('/api/employees').send(
      employeePayload('marketing.settings@test.local', {
        department: 'Marketing',
      }),
    );
    expect(refused.status).toBe(400);
    expect(refused.body.error).toBe(
      'Choose a department from the company settings',
    );

    const created = await owner.post('/api/employees').send(
      employeePayload('design.settings@test.local', { department: 'design' }),
    );
    expect(created.status).toBe(201);
    expect(created.body.employee.department).toBe('Design');

    const first = await owner.post('/api/employees').send(
      employeePayload('default.settings@test.local', { department: undefined }),
    );
    expect(first.status).toBe(201);
    expect(first.body.employee.department).toBe('Engineering');
  });
});
