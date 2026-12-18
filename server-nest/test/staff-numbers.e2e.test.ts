import { getConnectionToken } from '@nestjs/mongoose';
import type { Connection } from 'mongoose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Role } from '../src/common/enums/role.enum.js';
import { employeePayload } from './utils/factories.js';
import { listAll } from './utils/pagination.js';
import { createTestContext } from './utils/test-app.js';

const ADMIN = { email: 'admin@test.local', password: 'Admin#12345' };

interface EmployeeRow {
  id: string;
  email: string;
  staffNumber: string;
}

describe('Staff numbers', () => {
  let ctx: Awaited<ReturnType<typeof createTestContext>>;
  let admin: Awaited<ReturnType<typeof ctx.login>>;

  const list = () => listAll<EmployeeRow>(admin, '/api/employees');
  const employees = () =>
    (ctx.app.get(getConnectionToken()) as Connection).collection('employees');
  const rowFor = async (email: string) =>
    (await list()).find((row) => row.email === email);

  beforeAll(async () => {
    ctx = await createTestContext();
    await ctx.createUser(ADMIN.email, ADMIN.password, Role.ADMIN);
    admin = await ctx.login(ADMIN.email, ADMIN.password, 'admin');
  });

  afterAll(async () => {
    await ctx?.close();
  });

  it('gives each new employee the next number', async () => {
    const first = await admin
      .post('/api/employees')
      .send(employeePayload('first@test.local', { firstName: 'First' }));
    const second = await admin
      .post('/api/employees')
      .send(employeePayload('second@test.local', { firstName: 'Second' }));

    expect(first.status).toBe(201);
    expect(second.status).toBe(201);

    const rows = await list();
    const numbers = rows
      .filter((row) => row.email.endsWith('@test.local'))
      .map((row) => row.staffNumber)
      .sort();

    expect(numbers[0]).toBe('EMP-001');
    expect(numbers[1]).toBe('EMP-002');
    expect(new Set(numbers).size).toBe(numbers.length);
  });

  it('keeps the number an admin typed', async () => {
    const res = await admin
      .post('/api/employees')
      .send(employeePayload('typed@test.local', { staffNumber: 'HR/7' }));

    expect(res.status).toBe(201);
    expect((await rowFor('typed@test.local'))?.staffNumber).toBe('HR/7');
  });

  it('refuses a number somebody already has', async () => {
    const res = await admin
      .post('/api/employees')
      .send(employeePayload('taken@test.local', { staffNumber: 'hr/7' }));

    expect(res.status).toBe(409);
    expect(res.body.error).toMatch(/already belongs to/);
  });

  it('lets an admin change a number and audits the change', async () => {
    const row = await rowFor('typed@test.local');
    const res = await admin
      .put(`/api/employees/${row?.id}`)
      .send({ staffNumber: 'HR-008' });

    expect(res.status).toBe(200);
    expect((await rowFor('typed@test.local'))?.staffNumber).toBe('HR-008');

    const audit = await admin.get('/api/audit-logs?action=EMPLOYEE_UPDATED');
    const entry = (
      audit.body.data as { action: string; changes: { field: string }[] }[]
    ).find((event) => event.changes.some((change) => change.field === 'staffNumber'));
    expect(entry?.changes.map((change) => change.field)).toContain('staffNumber');
  });

  it('finds an employee by their number', async () => {
    const found = await listAll<EmployeeRow>(
      admin,
      '/api/employees?search=EMP-002',
    );

    expect(found).toHaveLength(1);
    expect(found[0].staffNumber).toBe('EMP-002');
  });

  it('numbers a record that has none the first time it is read', async () => {
    await admin
      .post('/api/employees')
      .send(employeePayload('legacy@test.local'));
    const before = await rowFor('legacy@test.local');
    await employees().updateOne(
      { email: 'legacy@test.local' },
      { $unset: { staffNumber: '' } },
    );

    const row = await rowFor('legacy@test.local');

    expect(before?.staffNumber).toMatch(/^EMP-\d+$/);
    expect(row?.staffNumber).toMatch(/^EMP-\d+$/);
    expect(
      (await employees().findOne({ email: 'legacy@test.local' }))?.staffNumber,
    ).toBe(row?.staffNumber);
  });

  it('settles one number when two reads arrive together', async () => {
    await admin
      .post('/api/employees')
      .send(employeePayload('raced@test.local'));
    await employees().updateOne(
      { email: 'raced@test.local' },
      { $unset: { staffNumber: '' } },
    );

    const [first, second] = await Promise.all([list(), list()]);
    const numbers = [first, second].map(
      (rows) =>
        rows.find((row) => row.email === 'raced@test.local')?.staffNumber,
    );
    const stored = (await employees().findOne({ email: 'raced@test.local' }))
      ?.staffNumber;

    expect(numbers[0]).toMatch(/^EMP-\d+$/);
    expect(numbers[1]).toBe(numbers[0]);
    expect(stored).toBe(numbers[0]);
  });

  it('treats an empty number as no change, so it cannot be cleared', async () => {
    const row = await rowFor('typed@test.local');
    const res = await admin
      .put(`/api/employees/${row?.id}`)
      .send({ staffNumber: '' });

    expect(res.status).toBe(200);
    expect((await rowFor('typed@test.local'))?.staffNumber).toBe('HR-008');
  });
});
