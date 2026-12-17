import { getModelToken } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Role } from '../src/common/enums/role.enum.js';
import { LeaveApplication } from '../src/leave/schemas/leave-application.schema.js';
import { employeePayload } from './utils/factories.js';
import { listAll } from './utils/pagination.js';
import { createTestContext } from './utils/test-app.js';

const ADMIN = { email: 'admin@test.local', password: 'Admin#12345' };
const TOTAL = 24;
const ZED_INDEX = 7;

interface Page<T> {
  data: T[];
  nextCursor: string | null;
  total?: number;
  unreadCount?: number;
}

interface Row {
  id?: string;
  _id?: string;
  email?: string;
}

const idOf = (row: Row) => row.id ?? row._id ?? '';

describe('Pagination', () => {
  let ctx: Awaited<ReturnType<typeof createTestContext>>;
  let admin: Awaited<ReturnType<typeof ctx.login>>;
  let zed: Awaited<ReturnType<typeof ctx.login>>;
  let zedId: string;
  const emails: string[] = [];

  const page = async <T = Row>(
    agent: typeof admin,
    path: string,
    status = 200,
  ) => {
    const res = await agent.get(path);
    expect(res.status, path).toBe(status);
    return res.body as Page<T>;
  };

  const cursorUrl = (path: string, cursor: string | null) =>
    `${path}${path.includes('?') ? '&' : '?'}cursor=${encodeURIComponent(cursor ?? '')}`;

  const createEmployee = async (index: number) => {
    const email = `pager${String(index).padStart(2, '0')}@test.local`;
    const payload = employeePayload(email, {
      firstName: index === ZED_INDEX ? 'Zed' : `Person${index}`,
      lastName: 'Pager',
    });
    const res = await admin.post('/api/employees').send(payload);
    expect(res.status).toBe(201);
    emails.push(email);
    return { id: res.body.employee._id as string, payload };
  };

  beforeAll(async () => {
    ctx = await createTestContext();
    await ctx.createUser(ADMIN.email, ADMIN.password, Role.ADMIN);
    admin = await ctx.login(ADMIN.email, ADMIN.password, 'admin');

    for (let index = 0; index < TOTAL; index += 1) {
      const created = await createEmployee(index);
      if (index === ZED_INDEX) {
        zedId = created.id;
        zed = await ctx.login(created.payload.email, created.payload.password, 'employee');
      }
    }
  });

  afterAll(async () => {
    await ctx?.close();
  });

  it('serves employees in pages of twenty, newest first, with the total on the first page only', async () => {
    const first = await page(admin, '/api/employees');

    expect(first.data).toHaveLength(20);
    expect(first.total).toBe(TOTAL);
    expect(first.nextCursor).toEqual(expect.any(String));
    expect(first.data[0].email).toBe(emails[TOTAL - 1]);

    const second = await page(admin, cursorUrl('/api/employees', first.nextCursor));
    expect(second.data).toHaveLength(TOTAL - 20);
    expect(second.total).toBeUndefined();
    expect(second.nextCursor).toBeNull();

    const ids = [...first.data, ...second.data].map(idOf);
    expect(new Set(ids).size).toBe(TOTAL);
  });

  it('honours the limit and refuses bad input', async () => {
    expect((await page(admin, '/api/employees?limit=5')).data).toHaveLength(5);

    for (const query of ['limit=51', 'limit=0', 'page=2', 'cursor=abc']) {
      const res = await admin.get(`/api/employees?${query}`);
      expect(res.status, query).toBe(400);
    }
    expect((await admin.get('/api/employees?cursor=abc')).body.error).toBe(
      'Invalid cursor',
    );
  });

  it('searches on the server and recounts', async () => {
    expect((await page(admin, '/api/employees?search=zed')).total).toBe(1);
    expect((await page(admin, '/api/employees?search=pager%20zed')).total).toBe(1);
    expect((await page(admin, '/api/employees?search=pager')).total).toBe(TOTAL);

    const none = await page(admin, '/api/employees?search=nobody');
    expect(none).toMatchObject({ data: [], total: 0, nextCursor: null });
    expect((await page(admin, '/api/employees?search=.*')).total).toBe(0);
    expect((await page(admin, '/api/employees?department=Sales')).total).toBe(0);
  });

  it('lists every employee in the directory without any money', async () => {
    const res = await page<Record<string, unknown>>(admin, '/api/employees/directory');

    expect(res.data).toHaveLength(TOTAL);
    expect(Object.keys(res.data[0]).sort()).toEqual([
      'department',
      'employmentStatus',
      'firstName',
      'id',
      'isDeleted',
      'lastName',
      'managerId',
      'position',
      'role',
    ]);
    expect(res.data.every((entry) => entry.role === 'EMPLOYEE')).toBe(true);
    expect((await zed.get('/api/employees/directory')).status).toBe(403);
  });

  it('pages the leave requests for admins and employees and searches by name', async () => {
    const leaves = ctx.app.get<Model<LeaveApplication>>(
      getModelToken(LeaveApplication.name),
      { strict: false },
    );
    await leaves.insertMany(
      Array.from({ length: 12 }, (_, index) => ({
        employeeId: zedId,
        type: 'ANNUAL',
        startDate: new Date(Date.UTC(2030, 0, index + 1)),
        endDate: new Date(Date.UTC(2030, 0, index + 1)),
        reason: `Seeded ${index}`,
        status: index % 2 === 0 ? 'PENDING' : 'APPROVED',
        approvals: [],
        createdAt: new Date(Date.UTC(2026, 5, 1, 10, index)),
      })),
    );

    const first = await page(admin, '/api/leave?limit=5');
    expect(first.data).toHaveLength(5);
    expect(first.total).toBe(12);
    expect(await listAll(admin, '/api/leave')).toHaveLength(12);
    expect((await page(admin, '/api/leave?status=APPROVED')).total).toBe(6);
    expect((await page(admin, '/api/leave?search=zed')).total).toBe(12);
    expect((await page(admin, '/api/leave?search=nobody')).total).toBe(0);

    const own = await page<Row>(zed, '/api/leave?limit=5');
    expect(own.data).toHaveLength(5);
    expect(own.nextCursor).toEqual(expect.any(String));
    expect(own).toMatchObject({ employee: { firstName: 'Zed', isDeleted: false } });
  });

  it('pages payslips and searches them by employee name', async () => {
    for (let month = 1; month <= 10; month += 1) {
      const res = await admin
        .post('/api/payslips')
        .send({ employeeId: zedId, month, year: 2026 });
      expect(res.status).toBe(201);
    }

    const first = await page(admin, '/api/payslips?limit=4');
    expect(first.data).toHaveLength(4);
    expect(first.total).toBe(10);
    expect(await listAll(admin, '/api/payslips')).toHaveLength(10);
    expect((await page(admin, '/api/payslips?search=zed')).total).toBe(10);
    expect((await page(admin, '/api/payslips?search=nobody')).total).toBe(0);

    const own = await page<{ employeeId: string }>(zed, '/api/payslips?limit=4');
    expect(own.data).toHaveLength(4);
    expect(typeof own.data[0].employeeId).toBe('string');
    expect(await listAll(zed, '/api/payslips')).toHaveLength(10);
  });

  it('pages notifications and keeps the unread count on every page', async () => {
    const first = await page(zed, '/api/notifications?limit=4');
    expect(first.data).toHaveLength(4);
    expect(first.total).toBe(10);
    expect(first.unreadCount).toBe(10);

    const second = await page(zed, cursorUrl('/api/notifications?limit=4', first.nextCursor));
    expect(second.data).toHaveLength(4);
    expect(second.unreadCount).toBe(10);

    const third = await page(zed, cursorUrl('/api/notifications?limit=4', second.nextCursor));
    expect(third.data).toHaveLength(2);
    expect(third.nextCursor).toBeNull();

    const ids = [...first.data, ...second.data, ...third.data].map(idOf);
    expect(new Set(ids).size).toBe(10);
    expect((await page(zed, '/api/notifications?unread=true')).total).toBe(10);
  });

  it('pages the audit log through every event', async () => {
    const first = await page(admin, '/api/audit-logs?limit=10');
    expect(first.total).toBeGreaterThan(TOTAL);

    const all = await listAll<Row>(admin, '/api/audit-logs');

    expect(all).toHaveLength(first.total ?? -1);
    expect(new Set(all.map(idOf)).size).toBe(all.length);
    expect((await page(admin, '/api/audit-logs?search=Person4%20Pager')).total).toBe(1);
  });

  it('keeps the pages stable when something new arrives between two requests', async () => {
    const before = (await listAll<Row>(admin, '/api/employees')).map(idOf);

    const first = await page(admin, '/api/employees?limit=5');
    await createEmployee(TOTAL);
    const seen = first.data.map(idOf);
    let cursor = first.nextCursor;
    while (cursor) {
      const next = await page(admin, cursorUrl('/api/employees?limit=5', cursor));
      seen.push(...next.data.map(idOf));
      cursor = next.nextCursor;
    }

    expect(seen).toEqual(before);
    expect((await page(admin, '/api/employees')).total).toBe(TOTAL + 1);
  });
});
