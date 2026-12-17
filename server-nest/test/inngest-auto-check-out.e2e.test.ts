import { getModelToken } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { statusFor } from '../src/attendance/attendance-rules.js';
import { cairoInstant } from '../src/attendance/corrections/correction-rules.js';
import { Attendance } from '../src/attendance/schemas/attendance.schema.js';
import { AttendanceStatus } from '../src/common/enums/attendance-status.enum.js';
import { DayType } from '../src/common/enums/day-type.enum.js';
import { Role } from '../src/common/enums/role.enum.js';
import { InngestFunctionsService } from '../src/inngest/inngest-functions.service.js';
import { NotificationType } from '../src/notifications/notification.types.js';
import { Notification } from '../src/notifications/schemas/notification.schema.js';
import { employeePayload } from './utils/factories.js';
import { createTestContext, type TestStep } from './utils/test-app.js';

const ADMIN = { email: 'admin@test.local', password: 'Admin#12345' };
const WORKER = employeePayload('worker.auto-checkout@test.local', {
  firstName: 'Mona',
  lastName: 'Adel',
});
const WORKDAY_END = '16:30';

const dayOf = (key: string) => new Date(`${key}T00:00:00.000Z`);

/** Runs every step at once instead of waiting for Inngest to resume the job. */
const step: TestStep = {
  sleep: async () => undefined,
  run: async (_id, fn) => fn(),
};

interface ClosedResult {
  reminderSent: boolean;
  closed?: boolean;
}

describe('Auto check-out', () => {
  let ctx: Awaited<ReturnType<typeof createTestContext>>;
  let attendance: Model<Attendance>;
  let notifications: Model<Notification>;
  let employeeId: string;

  const close = async (attendanceId: string) => {
    const job = ctx.functions.find((fn) => fn.id === 'auto-check-out');
    if (!job) throw new Error('The auto check-out function is not registered');

    return (await job.handler({
      event: { data: { employeeId, attendanceId } },
      step,
    })) as ClosedResult;
  };

  const seed = async (
    date: Date,
    checkIn: string,
    extra: Record<string, unknown> = {},
  ) => {
    const row = await attendance.create({
      employeeId,
      date,
      checkIn: cairoInstant(date, checkIn),
      status: statusFor(cairoInstant(date, checkIn)),
      ...extra,
    });
    return String(row._id);
  };

  const rowOf = async (id: string) =>
    (await attendance.findById(id).lean().exec())!;

  beforeAll(async () => {
    ctx = await createTestContext();
    await ctx.createUser(ADMIN.email, ADMIN.password, Role.ADMIN);
    const admin = await ctx.login(ADMIN.email, ADMIN.password, 'admin');

    const current = (await admin.get('/api/company-settings')).body;
    const updated = await admin
      .put('/api/company-settings')
      .send({ ...current, workdayEnd: WORKDAY_END });
    expect(updated.status).toBe(200);

    const created = await admin.post('/api/employees').send(WORKER);
    expect(created.status).toBe(201);
    employeeId = created.body.employee._id as string;

    // Registers the job with the fake Inngest client the test app installs.
    ctx.app.get(InngestFunctionsService).getFunctions();

    attendance = ctx.app.get<Model<Attendance>>(
      getModelToken(Attendance.name),
      { strict: false },
    );
    notifications = ctx.app.get<Model<Notification>>(
      getModelToken(Notification.name),
      { strict: false },
    );
  });

  afterAll(async () => {
    await ctx?.close();
  });

  it('closes a full day at the workday end and keeps the status the arrival earned', async () => {
    const date = dayOf('2026-11-02');
    const id = await seed(date, '08:30');

    expect(await close(id)).toEqual({ reminderSent: true, closed: true });

    const row = await rowOf(id);
    expect(row.checkOut).toEqual(cairoInstant(date, WORKDAY_END));
    expect(row.workingHours).toBe(8);
    expect(row.dayType).toBe(DayType.FULL_DAY);
    expect(row.status).toBe(AttendanceStatus.PRESENT);
    expect(row.autoClosed).toBe(true);

    expect(
      await notifications.countDocuments({
        type: NotificationType.AUTO_CHECK_OUT,
      }),
    ).toBe(1);
  });

  it('keeps a late arrival late and names the day by the hours worked', async () => {
    const date = dayOf('2026-11-03');
    const id = await seed(date, '09:20');

    expect(await close(id)).toEqual({ reminderSent: true, closed: true });

    const row = await rowOf(id);
    expect(row.checkOut).toEqual(cairoInstant(date, WORKDAY_END));
    expect(row.workingHours).toBe(7.17);
    expect(row.dayType).toBe(DayType.THREE_QUARTER_DAY);
    expect(row.status).toBe(AttendanceStatus.LATE);
    expect(row.autoClosed).toBe(true);
  });

  it('leaves a day that already has a check-out untouched', async () => {
    const date = dayOf('2026-11-04');
    const checkOut = cairoInstant(date, '11:30');
    const id = await seed(date, '09:00', {
      checkOut,
      workingHours: 2.5,
      dayType: DayType.SHORT_DAY,
    });

    expect(await close(id)).toEqual({ reminderSent: false });

    const row = await rowOf(id);
    expect(row.checkOut).toEqual(checkOut);
    expect(row.workingHours).toBe(2.5);
    expect(row.dayType).toBe(DayType.SHORT_DAY);
    expect(row.autoClosed).toBe(false);
  });

  it('leaves a check-in after the workday end open for a correction', async () => {
    const date = dayOf('2026-11-05');
    const id = await seed(date, '16:45');

    expect(await close(id)).toEqual({ reminderSent: true, closed: false });

    const row = await rowOf(id);
    expect(row.checkOut).toBeNull();
    expect(row.workingHours).toBeNull();
    expect(row.dayType).toBeNull();
    expect(row.autoClosed).toBe(false);
  });
});
