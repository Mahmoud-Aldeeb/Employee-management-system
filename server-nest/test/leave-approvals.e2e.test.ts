import { getModelToken } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Role } from '../src/common/enums/role.enum.js';
import { Employee } from '../src/employees/schemas/employee.schema.js';
import { employeePayload, leaveWindow } from './utils/factories.js';
import { createTestContext } from './utils/test-app.js';

const ADMIN = { email: 'admin@test.local', password: 'Admin#12345' };

const person = (key: string, firstName: string, lastName: string) =>
  employeePayload(`${key}.approvals@test.local`, { firstName, lastName });

const TOP = person('top', 'Top', 'Boss');
const MID = person('mid', 'Mid', 'Lead');
const LOW = person('low', 'Low', 'Staff');
const SOLO = person('solo', 'Solo', 'Worker');
const GONE = person('gone', 'Gone', 'Manager');
const ORPHAN = person('orphan', 'Orphan', 'Staff');

interface StepView {
  level: number;
  approverName: string;
  status: string;
  note: string | null;
  auto: boolean;
}

interface LeaveView {
  _id: string;
  status: string;
  approvals: StepView[];
}

interface InboxRow {
  id: string;
  waitingForMe: boolean;
  status: string;
  employee: { name: string } | null;
}

describe('Leave approvals', () => {
  let ctx: Awaited<ReturnType<typeof createTestContext>>;
  let admin: Awaited<ReturnType<typeof ctx.login>>;
  let top: Awaited<ReturnType<typeof ctx.login>>;
  let mid: Awaited<ReturnType<typeof ctx.login>>;
  let low: Awaited<ReturnType<typeof ctx.login>>;
  let solo: Awaited<ReturnType<typeof ctx.login>>;
  let firstLeave: LeaveView;
  let thirdLeave: LeaveView;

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

  const book = async (agent: typeof low, daysAhead: number) => {
    const window = leaveWindow(daysAhead, 1);
    const res = await agent.post('/api/leave').send({
      type: 'ANNUAL',
      startDate: window.start,
      endDate: window.end,
      reason: 'Approval test',
    });
    expect(res.status).toBe(201);
    return res.body.data as LeaveView;
  };

  const decide = (
    agent: typeof low,
    id: string,
    status: string,
    note?: string,
  ) =>
    agent.patch(`/api/leave/${id}`).send(note ? { status, note } : { status });

  const unread = async (agent: typeof low) => {
    const res = await agent.get('/api/notifications/unread-count');
    return res.body.count as number;
  };

  const inbox = async (agent: typeof low) => {
    const res = await agent.get('/api/leave/approvals');
    expect(res.status).toBe(200);
    return res.body.data as InboxRow[];
  };

  beforeAll(async () => {
    ctx = await createTestContext();
    await ctx.createUser(ADMIN.email, ADMIN.password, Role.ADMIN);
    admin = await ctx.login(ADMIN.email, ADMIN.password, 'admin');

    const topId = await create(TOP);
    const midId = await create(MID, topId);
    await create(LOW, midId);
    await create(SOLO);

    top = await ctx.login(TOP.email, TOP.password, 'employee');
    mid = await ctx.login(MID.email, MID.password, 'employee');
    low = await ctx.login(LOW.email, LOW.password, 'employee');
    solo = await ctx.login(SOLO.email, SOLO.password, 'employee');
  });

  afterAll(async () => {
    await ctx?.close();
  });

  it('opens one step for every manager above the employee', async () => {
    firstLeave = await book(low, 3);

    expect(firstLeave.status).toBe('PENDING');
    expect(
      firstLeave.approvals.map((step) => [
        step.level,
        step.approverName,
        step.status,
      ]),
    ).toEqual([
      [1, 'Mid Lead', 'PENDING'],
      [2, 'Top Boss', 'PENDING'],
    ]);
    expect(
      ctx.events.filter(
        (event) =>
          event.name === 'leave/pending' &&
          event.data.leaveApplicationId === firstLeave._id,
      ),
    ).toHaveLength(1);
  });

  it('tells only the first manager about the request', async () => {
    expect(await unread(mid)).toBe(1);
    expect(await unread(top)).toBe(0);
    expect(await unread(low)).toBe(0);
    expect(await unread(admin)).toBe(0);
  });

  it('lets only the manager whose turn it is decide', async () => {
    const byTop = await decide(top, firstLeave._id, 'APPROVED');
    expect(byTop.status).toBe(403);
    expect(byTop.body.error).toBe(
      'This request is not waiting for your approval',
    );

    expect((await decide(low, firstLeave._id, 'APPROVED')).status).toBe(403);
  });

  it('passes the request up after the first approval', async () => {
    const res = await decide(mid, firstLeave._id, 'APPROVED', 'Enjoy the trip');

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('PENDING');
    expect(res.body.data.approvals[0]).toMatchObject({
      status: 'APPROVED',
      note: 'Enjoy the trip',
    });
    expect(res.body.data.approvals[1].status).toBe('PENDING');
    expect(await unread(top)).toBe(1);
    expect(await unread(low)).toBe(0);
  });

  it('approves the request after the last manager and tells the employee', async () => {
    const res = await decide(top, firstLeave._id, 'APPROVED');

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('APPROVED');
    expect(
      res.body.data.approvals.every(
        (step: StepView) => step.status === 'APPROVED',
      ),
    ).toBe(true);

    const notifications = await low.get('/api/notifications');
    expect(notifications.body.data[0]).toMatchObject({
      type: 'LEAVE_DECIDED',
      title: 'Leave approved',
    });

    const again = await decide(top, firstLeave._id, 'APPROVED');
    expect(again.status).toBe(400);
    expect(again.body.error).toBe('This request has already been decided');
  });

  it('needs a reason to reject and stops the chain there', async () => {
    const leave = await book(low, 10);

    const missing = await decide(mid, leave._id, 'REJECTED');
    expect(missing.status).toBe(400);
    expect(missing.body.error).toContain(
      'A reason is required when rejecting a request',
    );
    expect((await decide(mid, leave._id, 'REJECTED', '   ')).status).toBe(400);

    const res = await decide(mid, leave._id, 'REJECTED', 'Busy period');
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('REJECTED');
    expect(res.body.data.approvals[0]).toMatchObject({
      status: 'REJECTED',
      note: 'Busy period',
    });
    expect(res.body.data.approvals[1].status).toBe('PENDING');

    expect((await decide(top, leave._id, 'APPROVED')).status).toBe(400);

    const notifications = await low.get('/api/notifications');
    expect(notifications.body.data[0].title).toBe('Leave rejected');
  });

  it('lists what waits for a manager and what they already decided', async () => {
    thirdLeave = await book(low, 17);

    const forMid = await inbox(mid);
    expect(forMid.find((row) => row.id === thirdLeave._id)).toMatchObject({
      waitingForMe: true,
      status: 'PENDING',
      employee: { name: 'Low Staff' },
    });
    expect(forMid.find((row) => row.id === firstLeave._id)).toMatchObject({
      waitingForMe: false,
      status: 'APPROVED',
    });

    expect(
      (await inbox(top)).some((row) => row.id === thirdLeave._id),
    ).toBe(false);

    await decide(mid, thirdLeave._id, 'APPROVED');

    expect(
      (await inbox(top)).find((row) => row.id === thirdLeave._id),
    ).toMatchObject({ waitingForMe: true });
  });

  it('previews the managers a request would go to', async () => {
    const chain = await low.get('/api/leave/approvers');
    expect(chain.status).toBe(200);
    expect(chain.body).toEqual({
      data: [
        { name: 'Mid Lead', position: 'Developer' },
        { name: 'Top Boss', position: 'Developer' },
      ],
      needsAdmin: false,
    });

    const alone = await solo.get('/api/leave/approvers');
    expect(alone.body).toEqual({ data: [], needsAdmin: true });

    expect((await admin.get('/api/leave/approvers')).status).toBe(403);
  });

  it('keeps the approvals list away from admins', async () => {
    expect((await admin.get('/api/leave/approvals')).status).toBe(403);
  });

  it('shows the employee who approved, who is still pending and why it was rejected', async () => {
    const res = await low.get('/api/leave');
    const mine = res.body.data as LeaveView[];

    expect(
      mine.find((leave) => leave._id === thirdLeave._id)?.approvals,
    ).toEqual([
      expect.objectContaining({ approverName: 'Mid Lead', status: 'APPROVED' }),
      expect.objectContaining({ approverName: 'Top Boss', status: 'PENDING' }),
    ]);
    expect(
      mine.some((leave) =>
        leave.approvals.some((step) => step.note === 'Busy period'),
      ),
    ).toBe(true);
  });

  it('waits for an admin when nobody is above the employee', async () => {
    const beforeMid = await unread(mid);
    const beforeAdmin = await unread(admin);

    const leave = await book(solo, 24);

    expect(leave.status).toBe('PENDING');
    expect(leave.approvals).toHaveLength(1);
    expect(leave.approvals[0]).toMatchObject({
      approverName: 'an administrator',
      status: 'PENDING',
      auto: false,
    });
    expect(await unread(mid)).toBe(beforeMid);
    expect(await unread(admin)).toBe(beforeAdmin + 1);

    const res = await decide(admin, leave._id, 'APPROVED');

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('APPROVED');
    expect(res.body.data.approvals[0]).toMatchObject({
      approverName: ADMIN.email,
      status: 'APPROVED',
    });
    expect((await solo.get('/api/notifications')).body.data[0].title).toBe(
      'Leave approved',
    );

    const audit = await admin.get('/api/audit-logs?action=LEAVE_APPROVED');
    const entry = audit.body.data.find(
      (row: { targetId: string }) => row.targetId === leave._id,
    );
    expect(entry).toMatchObject({ actorEmail: ADMIN.email });
    expect(entry.changes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: 'decidedBy', to: 'admin override' }),
      ]),
    );
  });

  it('lets an admin close a request that is waiting for a manager', async () => {
    const leave = await book(low, 30);
    const before = await unread(mid);

    const res = await decide(admin, leave._id, 'REJECTED', 'The team is away that week');

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('REJECTED');
    expect(res.body.data.approvals).toHaveLength(1);
    expect(res.body.data.approvals[0]).toMatchObject({
      approverName: ADMIN.email,
      status: 'REJECTED',
      note: 'The team is away that week',
    });
    expect(await unread(mid)).toBe(before);

    const audit = await admin.get('/api/audit-logs?action=LEAVE_REJECTED');
    const entry = audit.body.data.find(
      (row: { targetId: string }) => row.targetId === leave._id,
    );
    expect(entry.changes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: 'decidedBy', to: 'admin override' }),
        expect.objectContaining({ field: 'wasWaitingFor', to: 'Mid Lead' }),
      ]),
    );
  });

  it('records a manager decision in the audit log as a manager one', async () => {
    const leave = await book(low, 32);

    await decide(mid, leave._id, 'APPROVED');

    const audit = await admin.get('/api/audit-logs?action=LEAVE_APPROVED');
    const entry = audit.body.data.find(
      (row: { targetId: string }) => row.targetId === leave._id,
    );
    expect(entry).toMatchObject({ actorEmail: MID.email });
    expect(entry.changes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: 'decidedBy', to: 'manager' }),
      ]),
    );
  });

  it('filters the admin list by how long a request has waited', async () => {
    await book(low, 27);

    const waiting = await admin.get('/api/leave?waitingDays=1');
    expect(waiting.status).toBe(200);
    expect(waiting.body.data).toHaveLength(0);

    const everything = await admin.get('/api/leave');
    expect(everything.body.data.length).toBeGreaterThan(0);
  });

  it('refuses to let an admin decide their own request', async () => {
    const SELF = person('self', 'Self', 'Admin');
    const selfId = await create(SELF);
    const self = await ctx.login(SELF.email, SELF.password, 'employee');
    const leave = await book(self, 34);

    const granted = await admin
      .post('/api/admin-access/admins')
      .send({ employeeId: selfId, permissions: [] });
    expect(granted.status).toBe(201);

    const selfAdmin = await ctx.login(SELF.email, SELF.password, 'admin');
    const refused = await selfAdmin
      .patch(`/api/leave/${leave._id}`)
      .send({ status: 'APPROVED' });

    expect(refused.status).toBe(403);
    expect(refused.body.error).toBe('You cannot decide your own leave request');
  });

  it('refuses a request when none of the managers is available', async () => {
    const goneId = await create(GONE);
    await create(ORPHAN, goneId);
    const employees = ctx.app.get<Model<Employee>>(
      getModelToken(Employee.name),
      { strict: false },
    );
    await employees.updateOne(
      { _id: goneId },
      { isDeleted: true, employmentStatus: 'INACTIVE' },
    );
    const orphan = await ctx.login(ORPHAN.email, ORPHAN.password, 'employee');

    const res = await orphan.post('/api/leave').send({
      type: 'ANNUAL',
      startDate: leaveWindow(30, 1).start,
      endDate: leaveWindow(30, 1).end,
      reason: 'No one to ask',
    });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe(
      'Your manager is not available right now. Ask an admin to update your reporting line.',
    );
  });

  it('records only one decision when two arrive together', async () => {
    const leave = await book(low, 38);
    const before = await unread(top);

    const results = await Promise.all([
      decide(mid, leave._id, 'APPROVED'),
      decide(mid, leave._id, 'APPROVED'),
    ]);
    const statuses = results.map((res) => res.status).sort((a, b) => a - b);

    expect(statuses.filter((status) => status === 200)).toHaveLength(1);
    expect(statuses.filter((status) => status >= 400)).toHaveLength(1);
    expect(await unread(top)).toBe(before + 1);
  });

  it('refuses a decision from a manager who was deactivated', async () => {
    const leave = await book(low, 40);
    const employees = ctx.app.get<Model<Employee>>(
      getModelToken(Employee.name),
      { strict: false },
    );
    // Written straight to the record, the way a fix applied in the database
    // leaves it: the account flag stays as it was, so the request is stopped by
    // the decision guard rather than by the token check.
    await employees.updateOne(
      { email: MID.email },
      { isDeleted: true, employmentStatus: 'INACTIVE' },
    );

    const refused = await decide(mid, leave._id, 'APPROVED');
    expect(refused.status).toBe(403);
    expect(refused.body.error).toBe(
      'Your account is deactivated. You cannot decide leave requests.',
    );

    const mine = await low.get('/api/leave');
    const still = (mine.body.data as LeaveView[]).find(
      (row) => row._id === leave._id,
    );
    expect(still?.status).toBe('PENDING');

    await employees.updateOne(
      { email: MID.email },
      { isDeleted: false, employmentStatus: 'ACTIVE' },
    );
  });
});
