import { getModelToken } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AbsenceService } from '../src/attendance/absence/absence.service.js';
import { LeaveStatus } from '../src/common/enums/leave-status.enum.js';
import { LeaveType } from '../src/common/enums/leave-type.enum.js';
import { Role } from '../src/common/enums/role.enum.js';
import { cairoDay } from '../src/common/utils/cairo-time.js';
import { Employee } from '../src/employees/schemas/employee.schema.js';
import { LeaveApplication } from '../src/leave/schemas/leave-application.schema.js';
import { employeePayload, leaveWindow } from './utils/factories.js';
import { createTestContext } from './utils/test-app.js';

const ADMIN = { email: 'admin.cancel@test.local', password: 'Admin#12345' };

const person = (key: string, firstName: string, lastName: string) =>
  employeePayload(`${key}.cancel@test.local`, { firstName, lastName });

const TOP = person('top', 'Top', 'Boss');
const MID = person('mid', 'Mid', 'Lead');
const LOW = person('low', 'Low', 'Staff');
const LATE = person('late', 'Late', 'Starter');

const DAY_MS = 86_400_000;

interface StepView {
  level: number;
  approverName: string;
  status: string;
  note: string | null;
}

interface LeaveView {
  _id: string;
  status: string;
  startDate: string;
  endDate: string;
  cancelledAt: string | null;
  approvals: StepView[];
  cancellation: {
    status: string;
    reason: string;
    withdrawn: boolean;
    approvals: StepView[];
    decidedAt: string | null;
  } | null;
  canWithdraw?: boolean;
  canRequestCancellation?: boolean;
}

interface BalanceView {
  entitlement: number;
  taken: number;
  pending: number;
  remaining: number;
}

interface InboxRow {
  id: string;
  status: string;
  waitingForMe: boolean;
  waitingForCancellation: boolean;
  cancellation: { status: string } | null;
}

interface CalendarEntry {
  leaveId: string;
  cancellationPending: boolean;
}

describe('Leave cancellation', () => {
  let ctx: Awaited<ReturnType<typeof createTestContext>>;
  let admin: Awaited<ReturnType<typeof ctx.login>>;
  let top: Awaited<ReturnType<typeof ctx.login>>;
  let mid: Awaited<ReturnType<typeof ctx.login>>;
  let low: Awaited<ReturnType<typeof ctx.login>>;
  let leaves: Model<LeaveApplication>;
  let employees: Model<Employee>;
  let lowId: string;
  let lateId: string;

  const create = async (
    payload: ReturnType<typeof employeePayload>,
    managerId?: string,
  ) => {
    const res = await admin
      .post('/api/employees')
      .send(managerId ? { ...payload, managerId } : payload);
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    return res.body.employee._id as string;
  };

  const book = async (agent: typeof low, daysAhead: number) => {
    const window = leaveWindow(daysAhead, 2);
    const res = await agent.post('/api/leave').send({
      type: 'ANNUAL',
      startDate: window.start,
      endDate: window.end,
      reason: 'Cancellation test',
    });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    return res.body.data as LeaveView;
  };

  const decide = (agent: typeof low, id: string, note?: string) =>
    agent
      .patch(`/api/leave/${id}`)
      .send(note ? { status: 'APPROVED', note } : { status: 'APPROVED' });

  const approveFully = async (id: string) => {
    const first = await decide(mid, id);
    expect(first.status, JSON.stringify(first.body)).toBe(200);
    const second = await decide(top, id);
    expect(second.status, JSON.stringify(second.body)).toBe(200);
    return second.body.data as LeaveView;
  };

  /** The balance of the year the leave falls in, so dates never leak across years. */
  const balanceFor = async (date: string): Promise<BalanceView> => {
    const year = date.slice(0, 4);
    const res = await low.get(`/api/leave/balance?year=${year}`);
    expect(res.status).toBe(200);
    return res.body as BalanceView;
  };

  const mine = async (id: string) => {
    const res = await low.get('/api/leave?limit=50');
    expect(res.status).toBe(200);
    return (res.body.data as LeaveView[]).find((row) => row._id === id);
  };

  const inbox = async (agent: typeof low) => {
    const res = await agent.get('/api/leave/approvals');
    expect(res.status).toBe(200);
    return {
      rows: res.body.data as InboxRow[],
      waiting: res.body.waiting as number,
    };
  };

  const calendarEntries = async (month: string) => {
    const res = await low.get(`/api/leave/calendar?month=${month}`);
    expect(res.status).toBe(200);
    return (res.body.days as { entries: CalendarEntry[] }[]).flatMap(
      (day) => day.entries,
    );
  };

  const monthOf = (date: string) => date.slice(0, 7);

  beforeAll(async () => {
    ctx = await createTestContext();
    await ctx.createUser(ADMIN.email, ADMIN.password, Role.ADMIN);
    admin = await ctx.login(ADMIN.email, ADMIN.password, 'admin');

    const topId = await create(TOP);
    const midId = await create(MID, topId);
    lowId = await create(LOW, midId);
    lateId = await create(LATE);

    top = await ctx.login(TOP.email, TOP.password, 'employee');
    mid = await ctx.login(MID.email, MID.password, 'employee');
    low = await ctx.login(LOW.email, LOW.password, 'employee');

    leaves = ctx.app.get<Model<LeaveApplication>>(
      getModelToken(LeaveApplication.name),
    );
    employees = ctx.app.get<Model<Employee>>(getModelToken(Employee.name));
  });

  afterAll(async () => {
    await ctx?.close();
  });

  describe('withdrawing a request that is still waiting', () => {
    let pending: LeaveView;

    it('gives the days straight back', async () => {
      pending = await book(low, 20);
      expect(pending.status).toBe('PENDING');
      expect((await mine(pending._id))?.canWithdraw).toBe(true);
      const booked = await balanceFor(pending.startDate);
      expect(booked.pending).toBeGreaterThan(0);

      const res = await low
        .post(`/api/leave/${pending._id}/withdraw`)
        .send({ reason: 'Plans changed' });

      expect(res.status, JSON.stringify(res.body)).toBe(201);
      const withdrawn = res.body.data as LeaveView;
      expect(withdrawn.status).toBe(LeaveStatus.CANCELLED);
      expect(withdrawn.cancelledAt).toBeTruthy();
      expect(withdrawn.cancellation).toMatchObject({
        status: LeaveStatus.APPROVED,
        withdrawn: true,
        reason: 'Plans changed',
      });

      const after = await balanceFor(pending.startDate);
      expect(after.pending).toBe(booked.pending - 2);
      expect(after.taken).toBe(booked.taken);
      expect(after.remaining).toBe(booked.remaining + 2);
    });

    it('tells the manager the request left their queue', async () => {
      const res = await mid.get('/api/notifications');
      const latest = res.body.data[0];

      expect(latest.type).toBe('LEAVE_WITHDRAWN');
      expect(latest.message).toContain('Low Staff');
    });

    it('frees the dates for a new request', async () => {
      const res = await low.post('/api/leave').send({
        type: 'ANNUAL',
        startDate: pending.startDate.slice(0, 10),
        endDate: pending.endDate.slice(0, 10),
        reason: 'Same dates again',
      });

      expect(res.status, JSON.stringify(res.body)).toBe(201);
      await low.post(`/api/leave/${res.body.data._id}/withdraw`).send({});
    });

    it('refuses a second withdrawal', async () => {
      const res = await low
        .post(`/api/leave/${pending._id}/withdraw`)
        .send({});

      expect(res.status).toBe(400);
      expect(res.body.error).toBe('This request is already cancelled');
    });

    it('refuses a withdrawal once the request was approved', async () => {
      const approved = await book(low, 30);
      await approveFully(approved._id);

      const res = await low
        .post(`/api/leave/${approved._id}/withdraw`)
        .send({});

      expect(res.status).toBe(400);
      expect(res.body.error).toBe(
        'Only a request that is still waiting for approval can be withdrawn',
      );
    });
  });

  describe('cancelling an approved leave', () => {
    let approved: LeaveView;
    let booked: BalanceView;

    it('asks the same managers who approve leave, in the same order', async () => {
      approved = await book(low, 40);
      await approveFully(approved._id);
      booked = await balanceFor(approved.startDate);
      expect(booked.taken).toBeGreaterThan(0);

      const res = await low
        .post(`/api/leave/${approved._id}/cancellation`)
        .send({ reason: 'Trip cancelled' });

      expect(res.status, JSON.stringify(res.body)).toBe(201);
      const asked = res.body.data as LeaveView;
      expect(asked.status).toBe(LeaveStatus.APPROVED);
      expect(asked.cancellation?.status).toBe(LeaveStatus.PENDING);
      expect(
        asked.cancellation?.approvals.map((step) => [
          step.level,
          step.approverName,
          step.status,
        ]),
      ).toEqual([
        [1, 'Mid Lead', LeaveStatus.PENDING],
        [2, 'Top Boss', LeaveStatus.PENDING],
      ]);

      const stillMine = await balanceFor(approved.startDate);
      expect(stillMine.taken).toBe(booked.taken);
      expect(stillMine.remaining).toBe(booked.remaining);
    });

    it('shows the waiting cancellation in the manager inbox', async () => {
      const { rows, waiting } = await inbox(mid);
      const row = rows.find((entry) => entry.id === approved._id);

      expect(row?.waitingForCancellation).toBe(true);
      expect(row?.waitingForMe).toBe(false);
      expect(row?.cancellation?.status).toBe(LeaveStatus.PENDING);
      expect(waiting).toBeGreaterThan(0);
    });

    it('marks the leave on the calendar while it is only asked for', async () => {
      const entries = await calendarEntries(monthOf(approved.startDate));
      const entry = entries.find((item) => item.leaveId === approved._id);

      expect(entry?.cancellationPending).toBe(true);
    });

    it('hands the days back only when the last manager approves', async () => {
      const first = await mid
        .patch(`/api/leave/${approved._id}/cancellation`)
        .send({ status: 'APPROVED' });
      expect(first.status, JSON.stringify(first.body)).toBe(200);
      expect(first.body.data.cancellation.currentApproverId).toBeTruthy();
      expect(first.body.data.status).toBe(LeaveStatus.APPROVED);

      const between = await balanceFor(approved.startDate);
      expect(between.taken).toBe(booked.taken);

      const last = await top
        .patch(`/api/leave/${approved._id}/cancellation`)
        .send({ status: 'APPROVED' });

      expect(last.status, JSON.stringify(last.body)).toBe(200);
      expect(last.body.data.status).toBe(LeaveStatus.CANCELLED);
      expect(last.body.data.cancellation.status).toBe(LeaveStatus.APPROVED);

      const after = await balanceFor(approved.startDate);
      expect(after.taken).toBe(booked.taken - 2);
      expect(after.remaining).toBe(booked.remaining + 2);
    });

    it('tells the employee the cancellation went through', async () => {
      const res = await low.get('/api/notifications');
      const latest = res.body.data[0];

      expect(latest.type).toBe('LEAVE_CANCELLATION_DECIDED');
      expect(latest.title).toBe('Cancellation approved');
    });

    it('takes the leave off the calendar', async () => {
      const entries = await calendarEntries(monthOf(approved.startDate));

      expect(entries.some((item) => item.leaveId === approved._id)).toBe(false);
    });

    it('leaves the days free for a new request', async () => {
      const res = await low.post('/api/leave').send({
        type: 'ANNUAL',
        startDate: approved.startDate.slice(0, 10),
        endDate: approved.endDate.slice(0, 10),
        reason: 'Same dates again',
      });

      expect(res.status, JSON.stringify(res.body)).toBe(201);
      await low.post(`/api/leave/${res.body.data._id}/withdraw`).send({});
    });

    it('refuses a second decision on the same cancellation', async () => {
      const res = await mid
        .patch(`/api/leave/${approved._id}/cancellation`)
        .send({ status: 'APPROVED' });

      expect(res.status).toBe(400);
      expect(res.body.error).toBe(
        'No cancellation of this leave is waiting for a decision',
      );
    });
  });

  describe('a rejected cancellation leaves the leave alone', () => {
    let approved: LeaveView;

    it('keeps the days taken and the leave approved', async () => {
      approved = await book(low, 50);
      await approveFully(approved._id);
      const booked = await balanceFor(approved.startDate);
      await low
        .post(`/api/leave/${approved._id}/cancellation`)
        .send({ reason: 'Maybe not' });

      const res = await mid
        .patch(`/api/leave/${approved._id}/cancellation`)
        .send({ status: 'REJECTED', note: 'We still need you' });

      expect(res.status, JSON.stringify(res.body)).toBe(200);
      expect(res.body.data.status).toBe(LeaveStatus.APPROVED);
      expect(res.body.data.cancellation.status).toBe(LeaveStatus.REJECTED);
      expect(res.body.data.cancellation.approvals[0].note).toBe(
        'We still need you',
      );

      const after = await balanceFor(approved.startDate);
      expect(after.taken).toBe(booked.taken);

      const entries = await calendarEntries(monthOf(approved.startDate));
      expect(
        entries.find((item) => item.leaveId === approved._id)
          ?.cancellationPending,
      ).toBe(false);
    });

    it('lets the employee ask again', async () => {
      const row = await mine(approved._id);

      expect(row?.canRequestCancellation).toBe(true);
    });
  });

  describe('an admin can decide a cancellation', () => {
    it('cancels the leave and records who decided', async () => {
      const approved = await book(low, 60);
      await approveFully(approved._id);
      await low
        .post(`/api/leave/${approved._id}/cancellation`)
        .send({ reason: 'Handled by HR' });

      const res = await admin
        .patch(`/api/leave/${approved._id}/cancellation`)
        .send({ status: 'APPROVED', note: 'Confirmed with the manager' });

      expect(res.status, JSON.stringify(res.body)).toBe(200);
      expect(res.body.data.status).toBe(LeaveStatus.CANCELLED);
      expect(res.body.data.cancellation.approvals).toHaveLength(1);
      expect(res.body.data.cancellation.approvals[0]).toMatchObject({
        approverName: ADMIN.email,
        status: LeaveStatus.APPROVED,
        note: 'Confirmed with the manager',
      });
    });
  });

  describe('what it refuses', () => {
    it('will not let one employee cancel the leave of another', async () => {
      const mine = await book(low, 70);

      const res = await mid
        .post(`/api/leave/${mine._id}/cancellation`)
        .send({});

      expect(res.status).toBe(403);
      expect(res.body.error).toBe('This leave request is not yours');
      await low.post(`/api/leave/${mine._id}/withdraw`).send({});
    });

    it('will not cancel a leave that already started', async () => {
      const start = new Date(cairoDay().getTime() - 2 * DAY_MS);

      const [started] = await leaves.create([
        {
          employeeId: lowId,
          type: LeaveType.ANNUAL,
          startDate: start,
          endDate: new Date(start.getTime() + DAY_MS),
          reason: 'Already away',
          status: LeaveStatus.APPROVED,
          approvals: [],
          currentApproverId: null,
        },
      ]);

      const res = await low
        .post(`/api/leave/${String(started._id)}/cancellation`)
        .send({});

      expect(res.status).toBe(400);
      expect(res.body.error).toBe(
        'A leave that has already started cannot be cancelled',
      );
    });

    it('needs a reason when a manager rejects a cancellation', async () => {
      const approved = await book(low, 80);
      await approveFully(approved._id);
      await low
        .post(`/api/leave/${approved._id}/cancellation`)
        .send({});

      const res = await mid
        .patch(`/api/leave/${approved._id}/cancellation`)
        .send({ status: 'REJECTED' });

      expect(res.status).toBe(400);
    });

    it('refuses a cancellation from someone who is not the current approver', async () => {
      const approved = await book(low, 90);
      await approveFully(approved._id);
      await low
        .post(`/api/leave/${approved._id}/cancellation`)
        .send({});

      const res = await top
        .patch(`/api/leave/${approved._id}/cancellation`)
        .send({ status: 'APPROVED' });

      expect(res.status).toBe(403);
      expect(res.body.error).toBe(
        'This cancellation is not waiting for your approval',
      );
    });
  });

  describe('attendance', () => {
    const workingDayBack = (days: number) => {
      const cursor = new Date(cairoDay().getTime() - days * DAY_MS);
      while ([5, 6].includes(cursor.getUTCDay())) {
        cursor.setUTCDate(cursor.getUTCDate() - 1);
      }
      return cursor;
    };

    it('marks an absent employee once their leave is cancelled', async () => {
      const absence = ctx.app.get(AbsenceService);
      const day = workingDayBack(1);

      const [leave] = await leaves.create([
        {
          employeeId: lateId,
          type: LeaveType.ANNUAL,
          startDate: day,
          endDate: day,
          reason: 'Away',
          status: LeaveStatus.APPROVED,
          approvals: [],
          currentApproverId: null,
        },
      ]);

      await absence.markDay(day);
      const onLeave = await employees.findById(lateId).lean().exec();
      expect(onLeave?.employmentStatus).toBe('ACTIVE');

      const attendanceModel = ctx.app.get<Model<unknown>>(
        getModelToken('Attendance'),
      );
      const covered = await attendanceModel
        .findOne({ employeeId: lateId, date: day })
        .lean()
        .exec();
      expect(covered).toBeNull();

      await leaves.updateOne(
        { _id: leave._id },
        { $set: { status: LeaveStatus.CANCELLED } },
      );

      const run = await absence.markDay(day);
      expect(run.marked).toBeGreaterThan(0);

      const marked = await attendanceModel
        .findOne({ employeeId: lateId, date: day })
        .lean()
        .exec();
      expect(marked).toMatchObject({ status: 'ABSENT' });
    });
  });
});
