import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { getModelToken } from '@nestjs/mongoose';
import mongoose, { type Model } from 'mongoose';
import { Attendance } from '../src/attendance/schemas/attendance.schema.js';
import { AttendanceStatus } from '../src/common/enums/attendance-status.enum.js';
import { Role } from '../src/common/enums/role.enum.js';
import { cairoDay } from '../src/common/utils/cairo-time.js';
import { Holiday } from '../src/holidays/schemas/holiday.schema.js';
import { employeePayload } from './utils/factories.js';
import { createTestContext } from './utils/test-app.js';

const OWNER = { email: 'owner@test.local', password: 'Owner#12345' };
const LIMITED = { email: 'limited@test.local', password: 'Limited#12345' };
const STAFF = employeePayload('staff.holidays@test.local', {
  firstName: 'Staff',
  lastName: 'Member',
});

const DAY_MS = 86_400_000;

interface HolidayBody {
  name: string;
  date: string;
  repeatsYearly: boolean;
}

const body = (overrides: Partial<HolidayBody> = {}): HolidayBody => ({
  name: 'Company offsite',
  date: '2027-12-09',
  repeatsYearly: false,
  ...overrides,
});

/** The nth day from today that is neither a Friday nor a Saturday. */
function workingDayAhead(days: number) {
  const cursor = new Date(cairoDay().getTime() + days * DAY_MS);
  while ([5, 6].includes(cursor.getUTCDay())) {
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return cursor;
}

/** The nth working day before today, weekends skipped. */
function workingDayBack(days: number) {
  const cursor = new Date(cairoDay().getTime() - days * DAY_MS);
  while ([5, 6].includes(cursor.getUTCDay())) {
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  return cursor;
}

/** The working day before a given one. */
function previousWorkingDay(day: Date) {
  const cursor = new Date(day.getTime() - DAY_MS);
  while ([5, 6].includes(cursor.getUTCDay())) {
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  return cursor;
}

/** The working day after a given one. */
function nextWorkingDay(day: Date) {
  const cursor = new Date(day.getTime() + DAY_MS);
  while ([5, 6].includes(cursor.getUTCDay())) {
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return cursor;
}

/** Whether a `span`-day window starting at a day touches a holiday month-day. */
function coversHoliday(day: Date, span: number, taken: Set<string>) {
  for (let offset = 0; offset < span; offset += 1) {
    const at = new Date(day.getTime() + offset * DAY_MS);
    if (taken.has(key(at).slice(5))) return true;
  }
  return false;
}

/** Working days in a closed range, weekends and the given day off skipped. */
function workingDaysBetween(start: Date, end: Date, off: string) {
  let total = 0;
  for (let time = start.getTime(); time <= end.getTime(); time += DAY_MS) {
    const day = new Date(time);
    if ([5, 6].includes(day.getUTCDay())) continue;
    if (key(day) === off) continue;
    total += 1;
  }
  return total;
}

const key = (date: Date) => date.toISOString().slice(0, 10);

describe('Holidays', () => {
  let ctx: Awaited<ReturnType<typeof createTestContext>>;
  let owner: Awaited<ReturnType<typeof ctx.login>>;
  let limited: Awaited<ReturnType<typeof ctx.login>>;
  let staff: Awaited<ReturnType<typeof ctx.login>>;
  let staffId: string;
  let offsiteId: string;

  /**
   * The `MM-DD` of every holiday the company has, repeating or not. A day a
   * test picks must never fall on one: a holiday that repeats every year makes
   * the day the test computed a duplicate, and the run then fails on that date
   * alone. Picking the day from the holidays the test itself created keeps it
   * deterministic whatever day it runs on.
   */
  const holidayMonthDays = async () => {
    const res = await owner.get('/api/holidays');
    const holidays = res.body as Array<{ date: string }>;
    return new Set(holidays.map((holiday) => holiday.date.slice(5)));
  };

  /** The nth working day before today whose whole `span`-day window is free. */
  const freeDayBack = async (days: number, span = 1) => {
    const taken = await holidayMonthDays();
    let day = workingDayBack(days);
    while (coversHoliday(day, span, taken)) day = previousWorkingDay(day);
    return day;
  };

  /** The nth working day ahead whose whole `span`-day window is free. */
  const freeDayAhead = async (days: number, span = 1) => {
    const taken = await holidayMonthDays();
    let day = workingDayAhead(days);
    while (coversHoliday(day, span, taken)) day = nextWorkingDay(day);
    return day;
  };

  beforeAll(async () => {
    ctx = await createTestContext();
    await ctx.createUser(OWNER.email, OWNER.password, Role.ADMIN);
    await ctx.createUser(LIMITED.email, LIMITED.password, Role.ADMIN, {
      isOwnerAdmin: false,
      permissions: [],
    });

    owner = await ctx.login(OWNER.email, OWNER.password, 'admin');
    limited = await ctx.login(LIMITED.email, LIMITED.password, 'admin');

    const created = await owner.post('/api/employees').send(STAFF);
    expect(created.status).toBe(201);
    staffId = created.body.employee._id;
    staff = await ctx.login(STAFF.email, STAFF.password, 'employee');
  });

  afterAll(async () => {
    await ctx.close();
  });

  it('starts with no holidays', async () => {
    const res = await owner.get('/api/holidays');

    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it('refuses an admin without the edit settings permission', async () => {
    const res = await limited.post('/api/holidays').send(body());

    expect(res.status).toBe(403);
    expect((await owner.get('/api/holidays')).body).toEqual([]);
  });

  it('saves a holiday and writes the audit entry', async () => {
    const res = await owner.post('/api/holidays').send(body());

    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      name: 'Company offsite',
      date: '2027-12-09',
      repeatsYearly: false,
    });
    offsiteId = res.body.data.id;

    const list = await owner.get('/api/holidays');
    expect(list.body).toHaveLength(1);
    expect(list.body[0].date).toBe('2027-12-09');

    const audit = await owner.get('/api/audit-logs');
    const entry = audit.body.data.find(
      (row: { action: string }) => row.action === 'HOLIDAY_CREATED',
    );
    expect(entry).toBeDefined();
    expect(entry.actorEmail).toBe(OWNER.email);
    expect(entry.targetLabel).toBe('Company offsite');
    expect(entry.changes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: 'date', to: '2027-12-09' }),
        expect.objectContaining({ field: 'name', to: 'Company offsite' }),
      ]),
    );
  });

  it('lets employees read the holidays', async () => {
    const res = await staff.get('/api/holidays');

    expect(res.status).toBe(200);
    expect(res.body.map((holiday: { name: string }) => holiday.name)).toEqual([
      'Company offsite',
    ]);
  });

  it('refuses a day that is already a holiday, or a day that does not exist', async () => {
    const sameDay = await owner
      .post('/api/holidays')
      .send(body({ name: 'Another day off', date: '2027-12-09' }));
    expect(sameDay.status).toBe(400);
    expect(sameDay.body.error).toContain('already a holiday');

    const yearly = await owner
      .post('/api/holidays')
      .send(
        body({ name: 'Christmas', date: '2026-12-09', repeatsYearly: true }),
      );
    expect(yearly.status).toBe(400);

    const impossible = await owner
      .post('/api/holidays')
      .send(body({ date: '2027-02-30' }));
    expect(impossible.status).toBe(400);

    const unnamed = await owner.post('/api/holidays').send(body({ name: ' ' }));
    expect(unnamed.status).toBe(400);
    expect(unnamed.body.error).toContain('Enter the holiday name');
  });

  it('changes a holiday and writes the audit entry', async () => {
    const res = await owner
      .put(`/api/holidays/${offsiteId}`)
      .send(
        body({
          name: 'Company offsite',
          date: '2027-12-10',
          repeatsYearly: true,
        }),
      );

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      date: '2027-12-10',
      repeatsYearly: true,
    });

    const audit = await owner.get('/api/audit-logs');
    const entry = audit.body.data.find(
      (row: { action: string }) => row.action === 'HOLIDAY_UPDATED',
    );
    expect(entry).toBeDefined();
    expect(entry.changes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          field: 'date',
          from: '2027-12-09',
          to: '2027-12-10',
        }),
        expect.objectContaining({
          field: 'repeatsYearly',
          from: false,
          to: true,
        }),
      ]),
    );
  });

  it('keeps a holiday repeating every year', async () => {
    const res = await owner
      .post('/api/holidays')
      .send(
        body({
          name: 'Coptic Christmas',
          date: '2026-01-07',
          repeatsYearly: true,
        }),
      );

    expect(res.status).toBe(201);
    expect(res.body.data.repeatsYearly).toBe(true);
  });

  it('counts leave days around a holiday', async () => {
    const start = await freeDayAhead(3, 5);
    const end = new Date(start.getTime() + 2 * DAY_MS);
    while ([5, 6].includes(end.getUTCDay())) {
      end.setUTCDate(end.getUTCDate() + 1);
    }

    const holiday = await owner
      .post('/api/holidays')
      .send(body({ name: 'Mid-week day off', date: key(start) }));
    expect(holiday.status).toBe(201);

    const created = await staff.post('/api/leave').send({
      type: 'SICK',
      startDate: key(start),
      endDate: key(end),
      reason: 'Flu',
    });
    expect(created.status).toBe(201);

    const list = await staff.get('/api/leave');
    expect(list.body.data[0].days).toBe(
      workingDaysBetween(start, end, key(start)),
    );
  });

  it('refuses a leave that covers only holidays', async () => {
    const day = await freeDayAhead(20);
    const holiday = await owner
      .post('/api/holidays')
      .send(body({ name: 'Another day off', date: key(day) }));
    expect(holiday.status).toBe(201);

    const created = await staff.post('/api/leave').send({
      type: 'SICK',
      startDate: key(day),
      endDate: key(day),
      reason: 'Flu',
    });

    expect(created.status).toBe(400);
    expect(created.body.error).toContain('no working days');
  });

  it('refuses an attendance correction on a holiday', async () => {
    const day = await freeDayBack(10);
    const holiday = await owner
      .post('/api/holidays')
      .send(body({ name: 'Correction day off', date: key(day) }));
    expect(holiday.status).toBe(201);

    const res = await staff.post('/api/attendance/corrections').send({
      type: 'MISSING_CHECK_IN',
      date: key(day),
      checkIn: '09:00',
      checkOut: '17:00',
      reason: 'I was in the office',
    });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('This day is a public holiday');
  });

  it('drops the absences already written for a day that becomes a holiday', async () => {
    const attendance = ctx.app.get<Model<Attendance>>(
      getModelToken(Attendance.name),
    );
    const day = await freeDayBack(7);

    await attendance.create({
      employeeId: new mongoose.Types.ObjectId(staffId),
      date: day,
      status: AttendanceStatus.ABSENT,
    });

    const holiday = await owner
      .post('/api/holidays')
      .send(body({ name: 'A day that turned out to be off', date: key(day) }));
    expect(holiday.status).toBe(201);

    const left = await attendance.countDocuments({
      employeeId: new mongoose.Types.ObjectId(staffId),
      date: day,
    });
    expect(left).toBe(0);
  });

  it('removes a holiday and writes the audit entry', async () => {
    const res = await owner.delete(`/api/holidays/${offsiteId}`);

    expect(res.status).toBe(200);
    const list = await owner.get('/api/holidays');
    expect(
      list.body.some((holiday: { id: string }) => holiday.id === offsiteId),
    ).toBe(false);

    const audit = await owner.get('/api/audit-logs');
    const entry = audit.body.data.find(
      (row: { action: string }) => row.action === 'HOLIDAY_DELETED',
    );
    expect(entry).toBeDefined();
    expect(entry.targetLabel).toBe('Company offsite');
  });

  it('keeps the demo holidays away from the real company', async () => {
    const holidays = ctx.app.get<Model<Holiday>>(getModelToken(Holiday.name));
    await holidays.create({
      name: 'Demo only day',
      date: new Date('2027-03-03T00:00:00.000Z'),
      repeatsYearly: false,
      isDemo: true,
    });

    const list = await owner.get('/api/holidays');
    expect(
      list.body.some(
        (holiday: { name: string }) => holiday.name === 'Demo only day',
      ),
    ).toBe(false);
  });
});
