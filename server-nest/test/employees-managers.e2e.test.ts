import { getModelToken } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AuditLog } from '../src/audit/schemas/audit-log.schema.js';
import { AuditAction } from '../src/audit/audit.types.js';
import { Role } from '../src/common/enums/role.enum.js';
import { employeePayload } from './utils/factories.js';
import { listAll } from './utils/pagination.js';
import { createTestContext } from './utils/test-app.js';

const ADMIN = { email: 'admin@test.local', password: 'Admin#12345' };
const UNKNOWN_ID = '64b7f0c2e1d3a4b5c6d7e8f9';

interface EmployeeRow {
  id: string;
  managerId: string | null;
  managerName: string | null;
}

describe('Employee managers', () => {
  let ctx: Awaited<ReturnType<typeof createTestContext>>;
  let admin: Awaited<ReturnType<typeof ctx.login>>;
  let counter = 0;

  const create = async (
    extra: Record<string, unknown> = {},
    name = `Person${(counter += 1)}`,
  ) => {
    const res = await admin
      .post('/api/employees')
      .send(
        employeePayload(`${name.toLowerCase()}@test.local`, {
          firstName: name,
          lastName: 'Tester',
          ...extra,
        }),
      );
    expect(res.status).toBe(201);
    return res.body.employee._id as string;
  };

  const assign = (id: string, managerId: string | null) =>
    admin.put(`/api/employees/${id}`).send({ managerId });

  const row = async (id: string) =>
    (await listAll<EmployeeRow>(admin, '/api/employees')).find(
      (item) => item.id === id,
    );

  beforeAll(async () => {
    ctx = await createTestContext();
    await ctx.createUser(ADMIN.email, ADMIN.password, Role.ADMIN);
    admin = await ctx.login(ADMIN.email, ADMIN.password, 'admin');
  });

  afterAll(async () => {
    await ctx?.close();
  });

  it('stores the manager at creation and lists the manager name', async () => {
    const boss = await create({}, 'Boss');
    const member = await create({ managerId: boss }, 'Member');

    expect(await row(member)).toMatchObject({
      managerId: boss,
      managerName: 'Boss Tester',
    });
    expect(await row(boss)).toMatchObject({
      managerId: null,
      managerName: null,
    });
  });

  it('rejects an unknown or malformed manager', async () => {
    const unknown = await admin
      .post('/api/employees')
      .send(employeePayload('unknown@test.local', { managerId: UNKNOWN_ID }));
    expect(unknown.status).toBe(400);
    expect(unknown.body.error).toBe('Manager not found');

    const malformed = await admin
      .post('/api/employees')
      .send(employeePayload('malformed@test.local', { managerId: 'nope' }));
    expect(malformed.status).toBe(400);
    expect(malformed.body.error).toContain('managerId');
  });

  it('rejects an employee as their own manager', async () => {
    const id = await create();

    const res = await assign(id, id);

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('An employee cannot be their own manager');
  });

  it('rejects a reporting loop', async () => {
    const top = await create();
    const middle = await create({ managerId: top });
    const bottom = await create({ managerId: middle });

    const res = await assign(top, bottom);

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('This would create a reporting loop');
  });

  it('rejects a manager whose account is an admin', async () => {
    const adminEmployee = await create({ role: 'ADMIN' });
    const id = await create();

    const res = await assign(id, adminEmployee);

    expect(res.status).toBe(400);
    expect(res.body.error).toBe(
      'Only accounts with the Employee role can be managers',
    );
  });

  it('rejects a manager who is inactive', async () => {
    const inactive = await create();
    await admin
      .put(`/api/employees/${inactive}`)
      .send({ employmentStatus: 'INACTIVE' });
    const id = await create();

    const res = await assign(id, inactive);

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('The manager must be an active employee');
  });

  it('limits the reporting chain to five levels', async () => {
    const levels = [await create()];
    for (let level = 1; level <= 5; level += 1) {
      levels.push(await create({ managerId: levels[level - 1] }));
    }

    const res = await admin
      .post('/api/employees')
      .send(
        employeePayload('toodeep@test.local', { managerId: levels[5] }),
      );

    expect(res.status).toBe(400);
    expect(res.body.error).toBe(
      'The reporting chain cannot be longer than 5 levels',
    );
  });

  it('moves an employee to another manager and clears the manager', async () => {
    const first = await create();
    const second = await create();
    const member = await create({ managerId: first });

    expect((await assign(member, second)).status).toBe(200);
    expect((await row(member))?.managerId).toBe(second);

    expect((await assign(member, null)).status).toBe(200);
    expect(await row(member)).toMatchObject({
      managerId: null,
      managerName: null,
    });
  });

  it('keeps a manager with active reports from being deactivated', async () => {
    const manager = await create();
    const member = await create({ managerId: manager });

    const removed = await admin.delete(`/api/employees/${manager}`);
    expect(removed.status).toBe(400);
    expect(removed.body.error).toBe(
      'Move 1 direct report to another manager before deactivating this employee',
    );

    const inactive = await admin
      .put(`/api/employees/${manager}`)
      .send({ employmentStatus: 'INACTIVE' });
    expect(inactive.status).toBe(400);

    await assign(member, null);
    const allowed = await admin.delete(`/api/employees/${manager}`);
    expect(allowed.status).toBe(200);
  });

  it('keeps a manager with active reports from becoming an admin', async () => {
    const manager = await create();
    await create({ managerId: manager });

    const res = await admin
      .put(`/api/employees/${manager}`)
      .send({ role: 'ADMIN' });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe(
      'Move 1 direct report to another manager before changing this employee to Admin',
    );
  });

  it('records the manager change in the audit log with names', async () => {
    const boss = await create({}, 'Auditboss');
    const member = await create({}, 'Auditmember');
    await assign(member, boss);

    const audit = ctx.app.get<Model<AuditLog>>(getModelToken(AuditLog.name));
    const entries = await audit
      .find({ action: AuditAction.EMPLOYEE_UPDATED })
      .lean()
      .exec();
    const entry = entries.find((item) => String(item.targetId) === member);

    expect(entry?.changes).toEqual([
      expect.objectContaining({
        field: 'manager',
        from: null,
        to: 'Auditboss Tester',
      }),
    ]);
  });
});
