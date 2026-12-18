import { getModelToken } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { cairoInstant } from '../src/attendance/corrections/correction-rules.js';
import { Attendance } from '../src/attendance/schemas/attendance.schema.js';
import { Role } from '../src/common/enums/role.enum.js';
import { cairoDay } from '../src/common/utils/cairo-time.js';
import { employeePayload } from './utils/factories.js';
import { createTestContext } from './utils/test-app.js';

const ADMIN = { email: 'admin@test.local', password: 'Admin#12345' };

const person = (key: string, firstName: string, lastName: string) =>
  employeePayload(`${key}.corrections@test.local`, { firstName, lastName });

const TOP = person('top', 'Top', 'Boss');
const MID = person('mid', 'Mid', 'Lead');
const LOW = person('low', 'Low', 'Staff');
const SOLO = person('solo', 'Solo', 'Worker');

const HOUR_MS = 3_600_000;

const PNG_BYTES = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
  0x49, 0x48, 0x44, 0x52,
]);

function workdayBack(count: number) {
  const cursor = new Date(cairoDay());
  let found = 0;
  while (found < count) {
    cursor.setUTCDate(cursor.getUTCDate() - 1);
    if (![5, 6].includes(cursor.getUTCDay())) found += 1;
  }
  return cursor.toISOString().slice(0, 10);
}

function recentFriday() {
  const cursor = new Date(cairoDay());
  do {
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  } while (cursor.getUTCDay() !== 5);
  return cursor.toISOString().slice(0, 10);
}

interface CorrectionView {
  id: string;
  status: string;
  approvals: { approverName: string; status: string; note: string | null; auto: boolean }[];
  previous: { autoClosed: boolean; workingHours: number | null } | null;
  applied: { workingHours: number | null; checkOut: string | null } | null;
}

interface AttendanceRow {
  date: string;
  checkOut: string | null;
  workingHours: number | null;
  autoClosed: boolean;
  corrected: boolean;
}

describe('Attendance corrections', () => {
  let ctx: Awaited<ReturnType<typeof createTestContext>>;
  let admin: Awaited<ReturnType<typeof ctx.login>>;
  let top: Awaited<ReturnType<typeof ctx.login>>;
  let mid: Awaited<ReturnType<typeof ctx.login>>;
  let low: Awaited<ReturnType<typeof ctx.login>>;
  let solo: Awaited<ReturnType<typeof ctx.login>>;
  let lowId: string;
  let attendance: Model<Attendance>;
  let first: CorrectionView;

  const create = async (
    payload: ReturnType<typeof employeePayload>,
    managerId?: string,
  ) => {
    const res = await admin
      .post('/api/employees')
      .send(managerId ? { ...payload, managerId } : payload);
    expect(res.status).toBe(201);
    return res.body.employee._id as string;
  };

  const seedAutoClosed = async (employeeId: string, key: string) => {
    const date = new Date(`${key}T00:00:00.000Z`);
    const checkIn = cairoInstant(date, '08:50');
    await attendance.findOneAndUpdate(
      { employeeId, date },
      {
        employeeId,
        date,
        checkIn,
        checkOut: new Date(checkIn.getTime() + 4 * HOUR_MS),
        status: 'LATE',
        workingHours: 4,
        dayType: 'Half Day',
        autoClosed: true,
      },
      { upsert: true },
    );
  };

  const ask = (
    agent: typeof low,
    body: Record<string, unknown>,
  ) => agent.post('/api/attendance/corrections').send(body);

  const askWithFile = (
    agent: typeof low,
    body: Record<string, unknown>,
    file: { name: string; mime: string; bytes: Buffer },
  ) => {
    const request = agent.post('/api/attendance/corrections');
    for (const [key, value] of Object.entries(body)) {
      request.field(key, String(value));
    }
    return request.attach('file', file.bytes, {
      filename: file.name,
      contentType: file.mime,
    });
  };

  const missingCheckOut = (date: string, extra: Record<string, unknown> = {}) => ({
    type: 'MISSING_CHECK_OUT',
    date,
    checkOut: '17:30',
    reason: 'I forgot to clock out',
    ...extra,
  });

  const decide = (agent: typeof low, id: string, status: string, note?: string) =>
    agent
      .patch(`/api/attendance/corrections/${id}`)
      .send(note ? { status, note } : { status });

  const unread = async (agent: typeof low) =>
    (await agent.get('/api/notifications/unread-count')).body.count as number;

  const rowFor = async (agent: typeof low, key: string) => {
    const res = await agent.get('/api/attendance');
    return (res.body.data as AttendanceRow[]).find((row) =>
      row.date.startsWith(key),
    );
  };

  beforeAll(async () => {
    ctx = await createTestContext();
    await ctx.createUser(ADMIN.email, ADMIN.password, Role.ADMIN);
    admin = await ctx.login(ADMIN.email, ADMIN.password, 'admin');

    const topId = await create(TOP);
    const midId = await create(MID, topId);
    lowId = await create(LOW, midId);
    await create(SOLO);

    top = await ctx.login(TOP.email, TOP.password, 'employee');
    mid = await ctx.login(MID.email, MID.password, 'employee');
    low = await ctx.login(LOW.email, LOW.password, 'employee');
    solo = await ctx.login(SOLO.email, SOLO.password, 'employee');

    attendance = ctx.app.get<Model<Attendance>>(getModelToken(Attendance.name), {
      strict: false,
    });
  });

  afterAll(async () => {
    await ctx?.close();
  });

  it('asks the direct manager only and tells them', async () => {
    const day = workdayBack(1);
    await seedAutoClosed(lowId, day);

    const res = await ask(low, missingCheckOut(day, { evidenceUrl: 'https://example.com/t/1' }));

    expect(res.status).toBe(201);
    first = res.body.data;
    expect(first.status).toBe('PENDING');
    expect(first.approvals).toHaveLength(1);
    expect(first.approvals[0]).toMatchObject({
      approverName: 'Mid Lead',
      status: 'PENDING',
    });
    expect(await unread(mid)).toBe(1);
    expect(await unread(top)).toBe(0);
    expect(await unread(admin)).toBe(0);
  });

  it('allows one pending request per day', async () => {
    const res = await ask(low, missingCheckOut(workdayBack(1)));

    expect(res.status).toBe(409);
    expect(res.body.error).toBe('There is already a pending correction for this day');
  });

  it('validates what the employee sends', async () => {
    const future = new Date(cairoDay().getTime() + 86_400_000).toISOString().slice(0, 10);
    const longAgo = new Date(cairoDay().getTime() - 30 * 86_400_000)
      .toISOString()
      .slice(0, 10);

    expect((await ask(low, missingCheckOut(workdayBack(2), { checkOut: '5pm' }))).status).toBe(400);
    expect((await ask(low, missingCheckOut(workdayBack(2), { reason: '  ' }))).status).toBe(400);
    expect(
      (await ask(low, missingCheckOut(workdayBack(2), { evidenceUrl: 'javascript:alert(1)' })))
        .status,
    ).toBe(400);

    const ahead = await ask(low, missingCheckOut(future));
    expect(ahead.body.error).toBe('You cannot correct a day that has not happened yet');
    const old = await ask(low, missingCheckOut(longAgo));
    expect(old.body.error).toBe('Corrections are limited to the last 14 days');
    const weekend = await ask(low, missingCheckOut(recentFriday()));
    expect(weekend.body.error).toBe('This day is a weekend');

    const nothing = await ask(low, missingCheckOut(workdayBack(2)));
    expect(nothing.status).toBe(400);
    expect(nothing.body.error).toBe('There is no check-in on this day to complete');
  });

  it('lets only the direct manager decide', async () => {
    const byTop = await decide(top, first.id, 'APPROVED');
    expect(byTop.status).toBe(403);
    expect(byTop.body.error).toBe('This request is not waiting for your approval');
    expect((await decide(low, first.id, 'APPROVED')).status).toBe(403);
  });

  it('applies an approved correction to the attendance and keeps the before and after', async () => {
    const day = workdayBack(1);

    const res = await decide(mid, first.id, 'APPROVED', 'Thanks for flagging it');

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('APPROVED');
    expect(res.body.data.approvals[0]).toMatchObject({
      status: 'APPROVED',
      note: 'Thanks for flagging it',
    });
    expect(res.body.data.previous).toMatchObject({ autoClosed: true, workingHours: 4 });
    expect(res.body.data.applied).toMatchObject({ workingHours: 8.67 });

    expect(await rowFor(low, day)).toMatchObject({
      workingHours: 8.67,
      autoClosed: false,
      corrected: true,
    });

    const notifications = await low.get('/api/notifications');
    expect(notifications.body.data[0]).toMatchObject({
      type: 'CORRECTION_DECIDED',
      title: 'Correction approved',
    });
    expect((await decide(mid, first.id, 'APPROVED')).status).toBe(400);
  });

  it('needs a reason to reject and leaves the attendance as it was', async () => {
    const day = workdayBack(2);
    await seedAutoClosed(lowId, day);
    const created = await ask(low, missingCheckOut(day));
    const id = created.body.data.id as string;

    const missing = await decide(mid, id, 'REJECTED');
    expect(missing.status).toBe(400);
    expect(missing.body.error).toContain('A reason is required when rejecting a request');

    const res = await decide(mid, id, 'REJECTED', 'You left at 15:00, please check again');
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('REJECTED');
    expect(res.body.data.applied).toBeNull();

    expect(await rowFor(low, day)).toMatchObject({ autoClosed: true, corrected: false, workingHours: 4 });
    expect((await low.get('/api/notifications')).body.data[0].title).toBe('Correction rejected');
  });

  it('lists the requests for the employee, the manager and the admin', async () => {
    const mine = await low.get('/api/attendance/corrections');
    expect(mine.status).toBe(200);
    expect(mine.body.data).toHaveLength(2);

    const inbox = await mid.get('/api/attendance/corrections/approvals');
    expect(inbox.body.data).toHaveLength(2);
    expect(inbox.body.data[0]).toMatchObject({
      waitingForMe: false,
      employee: { name: 'Low Staff' },
    });

    const all = await admin.get('/api/attendance/corrections/all');
    expect(all.status).toBe(200);
    expect(all.body.data).toHaveLength(2);
    expect(
      (await admin.get('/api/attendance/corrections/all?status=REJECTED')).body.data,
    ).toHaveLength(1);

    expect((await admin.get('/api/attendance/corrections/approvals')).status).toBe(403);
    expect((await low.get('/api/attendance/corrections/all')).status).toBe(403);
  });

  it('waits for an admin when nobody is above the employee', async () => {
    const day = workdayBack(3);
    const beforeMid = await unread(mid);
    const beforeAdmin = await unread(admin);

    const res = await ask(solo, {
      type: 'LOCATION_FAILED',
      date: day,
      checkIn: '09:05',
      checkOut: '17:10',
      reason: 'The GPS never found the office',
    });

    expect(res.status).toBe(201);
    expect(res.body.data.status).toBe('PENDING');
    expect(res.body.data.approvals[0]).toMatchObject({
      approverName: 'an administrator',
      status: 'PENDING',
      auto: false,
    });
    expect(res.body.data.applied).toBeNull();
    expect(await unread(mid)).toBe(beforeMid);
    expect(await unread(admin)).toBe(beforeAdmin + 1);

    const decided = await decide(admin, res.body.data.id, 'APPROVED');
    expect(decided.status).toBe(200);
    expect(decided.body.data.status).toBe('APPROVED');
    expect(decided.body.data.approvals[0]).toMatchObject({
      approverName: ADMIN.email,
      status: 'APPROVED',
    });
    expect(await rowFor(solo, day)).toMatchObject({ corrected: true, autoClosed: false });

    const audit = await admin.get('/api/audit-logs?action=CORRECTION_APPROVED');
    const entry = audit.body.data.find(
      (row: { targetId: string }) => row.targetId === res.body.data.id,
    );
    expect(entry).toMatchObject({ actorEmail: ADMIN.email });
    expect(entry.changes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: 'decidedBy', to: 'admin override' }),
      ]),
    );
  });

  it('lets an admin close a correction that is waiting for a manager', async () => {
    const day = workdayBack(5);
    await seedAutoClosed(lowId, day);
    const created = await ask(low, missingCheckOut(day));
    const id = created.body.data.id as string;
    const before = await unread(mid);

    const res = await decide(admin, id, 'REJECTED', 'The manager is away, ask again Monday');

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('REJECTED');
    expect(res.body.data.approvals).toHaveLength(1);
    expect(res.body.data.approvals[0]).toMatchObject({
      approverName: ADMIN.email,
      status: 'REJECTED',
    });
    expect(await unread(mid)).toBe(before);

    const audit = await admin.get('/api/audit-logs?action=CORRECTION_REJECTED');
    const entry = audit.body.data.find(
      (row: { targetId: string }) => row.targetId === id,
    );
    expect(entry.changes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: 'decidedBy', to: 'admin override' }),
        expect.objectContaining({ field: 'wasWaitingFor', to: 'Mid Lead' }),
      ]),
    );
  });

  it('refuses to let an admin decide their own correction', async () => {
    const SELF = person('self', 'Self', 'Admin');
    const selfId = await create(SELF);
    const self = await ctx.login(SELF.email, SELF.password, 'employee');

    const day = workdayBack(6);
    const created = await ask(self, {
      type: 'LOCATION_FAILED',
      date: day,
      checkIn: '09:00',
      checkOut: '17:00',
      reason: 'The GPS never found the office',
    });
    expect(created.status).toBe(201);

    const granted = await admin
      .post('/api/admin-access/admins')
      .send({ employeeId: selfId, permissions: [] });
    expect(granted.status).toBe(201);

    const selfAdmin = await ctx.login(SELF.email, SELF.password, 'admin');
    const refused = await selfAdmin
      .patch(`/api/attendance/corrections/${created.body.data.id}`)
      .send({ status: 'APPROVED' });

    expect(refused.status).toBe(403);
    expect(refused.body.error).toBe('You cannot decide your own correction request');
  });

  it('refuses to apply a correction when the day changed since the request', async () => {
    const day = workdayBack(4);
    await seedAutoClosed(lowId, day);
    const created = await ask(low, missingCheckOut(day));
    const id = created.body.data.id as string;

    await attendance.updateOne(
      { employeeId: lowId, date: new Date(`${day}T00:00:00.000Z`) },
      { autoClosed: false },
    );

    const res = await decide(mid, id, 'APPROVED');

    expect(res.status).toBe(400);
    expect(res.body.error).toContain('can no longer be applied');
  });

  it('keeps the correction endpoints away from other roles', async () => {
    expect((await admin.post('/api/attendance/corrections').send(missingCheckOut(workdayBack(1)))).status).toBe(403);
    expect((await admin.get('/api/attendance/corrections')).status).toBe(403);
  });

  it('keeps the file an employee attaches and shows it to the approver', async () => {
    let created: { status: number; body: any } | null = null;
    for (const days of [7, 8, 9, 10, 11]) {
      const day = workdayBack(days);
      await seedAutoClosed(lowId, day);
      const attempt = await askWithFile(low, missingCheckOut(day), {
        name: 'screen.png',
        mime: 'image/png',
        bytes: PNG_BYTES,
      });
      if (attempt.status === 201) {
        created = attempt;
        break;
      }
    }
    expect(created, 'no free day to ask about').not.toBeNull();

    const view = created!.body.data;
    expect(view.evidence).toMatchObject({
      name: 'screen.png',
      mimeType: 'image/png',
      sizeBytes: PNG_BYTES.length,
    });
    expect(view.evidence.downloadUrl).toBe(
      `/attendance/corrections/${view.id}/evidence`,
    );

    const mine = await low.get(`/api${view.evidence.downloadUrl}`);
    expect(mine.status).toBe(200);
    expect(Buffer.from(mine.body).equals(PNG_BYTES)).toBe(true);

    const approver = await mid.get(`/api${view.evidence.downloadUrl}`);
    expect(approver.status).toBe(200);
    expect(approver.headers['content-disposition']).toContain('attachment');

    const stranger = await solo.get(`/api${view.evidence.downloadUrl}`);
    expect(stranger.status).toBe(403);
  });
});
