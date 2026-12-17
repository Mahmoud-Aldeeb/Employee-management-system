import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { getModelToken } from '@nestjs/mongoose';
import mongoose, { type Model } from 'mongoose';
import { AbsenceService } from '../src/attendance/absence/absence.service.js';
import { Attendance } from '../src/attendance/schemas/attendance.schema.js';
import { AttendanceStatus } from '../src/common/enums/attendance-status.enum.js';
import { LeaveStatus } from '../src/common/enums/leave-status.enum.js';
import { LeaveType } from '../src/common/enums/leave-type.enum.js';
import { Role } from '../src/common/enums/role.enum.js';
import { cairoDay } from '../src/common/utils/cairo-time.js';
import { Employee } from '../src/employees/schemas/employee.schema.js';
import { LeaveApplication } from '../src/leave/schemas/leave-application.schema.js';
import { employeePayload } from './utils/factories.js';
import { createTestContext } from './utils/test-app.js';

const ADMIN = { email: 'admin.absence@test.local', password: 'Admin#12345' };

const DAY_MS = 86_400_000;
const key = (date: Date) => date.toISOString().slice(0, 10);

/** The nth working day before today, weekends skipped. */
function workingDayBack(days: number) {
  const cursor = new Date(cairoDay().getTime() - days * DAY_MS);
  while ([5, 6].includes(cursor.getUTCDay())) {
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  return cursor;
}

describe('Absence marking', () => {
  let ctx: Awaited<ReturnType<typeof createTestContext>>;
  let admin: Awaited<ReturnType<typeof ctx.login>>;
  let absence: AbsenceService;
  let attendance: Model<Attendance>;

  const ids: Record<string, string> = {};
  let target: Date;

  const create = async (
    name: string,
    email: string,
    overrides: Record<string, unknown> = {},
  ) => {
    const res = await admin
      .post('/api/employees')
      .send(employeePayload(email, { firstName: name, ...overrides }));
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    ids[name] = res.body.employee._id;
    return res.body.employee._id as string;
  };

  beforeAll(async () => {
    ctx = await createTestContext();
    await ctx.createUser(ADMIN.email, ADMIN.password, Role.ADMIN);
    admin = await ctx.login(ADMIN.email, ADMIN.password, 'admin');

    absence = ctx.app.get(AbsenceService);
    attendance = ctx.app.get<Model<Attendance>>(getModelToken(Attendance.name));

    target = workingDayBack(1);

    await create('plain', 'plain.absence@test.local');
    await create('plainSecond', 'plain-second.absence@test.local');
    await create(
      'plainWithoutDeletedFlag',
      'plain-missing-deleted.absence@test.local',
    );
    await create('attended', 'attended.absence@test.local');
    await create('onLeave', 'leave.absence@test.local');
    await create('newcomer', 'new.absence@test.local', {
      joinDate: key(cairoDay()),
    });
    await create('gone', 'gone.absence@test.local');

    const employees = ctx.app.get<Model<Employee>>(
      getModelToken(Employee.name),
    );
    await employees.updateOne(
      { _id: new mongoose.Types.ObjectId(ids.gone) },
      { $set: { isDeleted: true } },
    );
    await employees.updateOne(
      { _id: new mongoose.Types.ObjectId(ids.plainWithoutDeletedFlag) },
      { $unset: { isDeleted: 1 } },
    );

    await attendance.create({
      employeeId: new mongoose.Types.ObjectId(ids.attended),
      date: target,
      checkIn: new Date(target.getTime() + 7 * 60 * 60 * 1000),
      status: AttendanceStatus.PRESENT,
    });

    const leaves = ctx.app.get<Model<LeaveApplication>>(
      getModelToken(LeaveApplication.name),
    );
    await leaves.create({
      employeeId: new mongoose.Types.ObjectId(ids.onLeave),
      type: LeaveType.ANNUAL,
      startDate: target,
      endDate: target,
      reason: 'Family trip',
      status: LeaveStatus.APPROVED,
    });
  });

  afterAll(async () => {
    await ctx?.close();
  });

  const rowsFor = (employeeId: string, date: Date) =>
    attendance.find({
      employeeId: new mongoose.Types.ObjectId(employeeId),
      date,
    });

  it('marks eligible employees with one bulk write', async () => {
    const bulkWrite = vi.spyOn(attendance, 'bulkWrite');
    const run = await absence.markDay(target);

    expect(run).toEqual({ date: key(target), marked: 3, skipped: null });
    expect(bulkWrite).toHaveBeenCalledTimes(1);
    expect(bulkWrite.mock.calls[0][0]).toHaveLength(3);
    bulkWrite.mockRestore();

    for (const name of ['plain', 'plainSecond', 'plainWithoutDeletedFlag']) {
      const row = await rowsFor(ids[name], target).lean().exec();
      expect(row).toHaveLength(1);
      expect(row[0]).toMatchObject({
        status: AttendanceStatus.ABSENT,
        checkIn: null,
        checkOut: null,
        checkInLocation: null,
        checkOutLocation: null,
        workingHours: null,
        dayType: null,
        autoClosed: false,
        corrected: false,
      });
      expect(row[0]?.createdAt).toBeInstanceOf(Date);
      expect(row[0]?.updatedAt).toBeInstanceOf(Date);
    }
  });

  it('leaves alone everyone who worked, took leave, joined later or left', async () => {
    expect(await rowsFor(ids.onLeave, target).countDocuments()).toBe(0);
    expect(await rowsFor(ids.newcomer, target).countDocuments()).toBe(0);
    expect(await rowsFor(ids.gone, target).countDocuments()).toBe(0);

    const worked = await rowsFor(ids.attended, target).lean().exec();
    expect(worked).toHaveLength(1);
    expect(worked[0].status).toBe(AttendanceStatus.PRESENT);
  });

  it('writes nothing when it runs a second time', async () => {
    const run = await absence.markDay(target);

    expect(run.marked).toBe(0);
    expect(await rowsFor(ids.plain, target).countDocuments()).toBe(1);
    expect(await attendance.countDocuments({ date: target })).toBe(4);
  });

  it('skips a weekend and a public holiday', async () => {
    const friday = (() => {
      const cursor = new Date(cairoDay().getTime() - DAY_MS);
      while (cursor.getUTCDay() !== 5)
        cursor.setUTCDate(cursor.getUTCDate() - 1);
      return cursor;
    })();

    expect(await absence.markDay(friday)).toEqual({
      date: key(friday),
      marked: 0,
      skipped: 'weekend',
    });

    const day = workingDayBack(4);
    const created = await admin.post('/api/holidays').send({
      name: 'A day off',
      date: key(day),
      repeatsYearly: false,
    });
    expect(created.status).toBe(201);

    expect(await absence.markDay(day)).toEqual({
      date: key(day),
      marked: 0,
      skipped: 'holiday',
    });
    expect(await attendance.countDocuments({ date: day })).toBe(0);
  });

  it('never judges a day that is not over', async () => {
    const run = await absence.markDay(cairoDay());

    expect(run.marked).toBe(0);
    expect(await attendance.countDocuments({ date: cairoDay() })).toBe(0);
  });

  it('shows the absence in the employee attendance history', async () => {
    const plain = await ctx.login(
      'plain.absence@test.local',
      'Temp#12345',
      'employee',
    );
    const res = await plain.get('/api/attendance');

    expect(res.status).toBe(200);
    const record = res.body.data.find(
      (row: { date: string }) => row.date.slice(0, 10) === key(target),
    );
    expect(record).toMatchObject({ status: 'ABSENT', checkIn: null });
  });

  it('counts an absence apart from the day attendance', async () => {
    const before = await admin.get('/api/dashboard');
    const absentBefore = before.body.absentToday as number;

    await attendance.create({
      employeeId: new mongoose.Types.ObjectId(ids.plain),
      date: cairoDay(),
      status: AttendanceStatus.ABSENT,
    });

    const after = await admin.get('/api/dashboard');
    expect(after.body.absentToday).toBe(absentBefore + 1);
    expect(after.body.todayAttendance).toBe(before.body.todayAttendance);
  });

  it('does not call anyone late for checking in on a holiday', async () => {
    await admin.put('/api/company-settings').send({
      companyName: 'My Company',
      workdayStart: '00:00',
      workdayEnd: '23:59',
      lateGraceMinutes: 0,
      weekendDays: [5, 6],
      departments: ['Engineering'],
    });

    const holiday = await admin.post('/api/holidays').send({
      name: 'Company birthday',
      date: key(cairoDay()),
      repeatsYearly: false,
    });
    expect(holiday.status).toBe(201);

    const attended = await ctx.login(
      'attended.absence@test.local',
      'Temp#12345',
      'employee',
    );
    const clocked = await attended
      .post('/api/attendance')
      .send({ direction: 'CHECK_IN' });

    expect(clocked.status).toBe(200);
    expect(clocked.body.data.status).toBe('PRESENT');
  });
});
