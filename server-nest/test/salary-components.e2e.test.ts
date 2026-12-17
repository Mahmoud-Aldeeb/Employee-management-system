import { getConnectionToken } from '@nestjs/mongoose';
import { Types, type Connection } from 'mongoose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Role } from '../src/common/enums/role.enum.js';
import { SalaryComponentsMigration } from '../src/maintenance/salary-components.migration.js';
import { employeePayload } from './utils/factories.js';
import { createTestContext } from './utils/test-app.js';

const ADMIN = { email: 'admin@test.local', password: 'Admin#12345' };
const SARA = 'sara.components@test.local';

const COMPONENTS = [
  { name: 'Housing allowance', kind: 'EARNING', basis: 'FIXED', value: 1000 },
  {
    name: 'Social insurance',
    kind: 'DEDUCTION',
    basis: 'PERCENT_OF_BASIC',
    value: 11,
  },
  { name: 'Loan', kind: 'DEDUCTION', basis: 'FIXED', value: 500 },
];

describe('Salary components', () => {
  let ctx: Awaited<ReturnType<typeof createTestContext>>;
  let admin: Awaited<ReturnType<typeof ctx.login>>;
  let sara: Awaited<ReturnType<typeof ctx.login>>;
  let employeeId: string;

  beforeAll(async () => {
    ctx = await createTestContext();
    await ctx.createUser(ADMIN.email, ADMIN.password, Role.ADMIN);
    admin = await ctx.login(ADMIN.email, ADMIN.password, 'admin');

    const payload = employeePayload(SARA, { firstName: 'Sara' });
    delete (payload as { allowances?: number }).allowances;
    delete (payload as { deductions?: number }).deductions;
    const created = await admin.post('/api/employees').send({
      ...payload,
      basicSalary: 8000,
      components: COMPONENTS,
    });
    employeeId = created.body.employee._id;
    sara = await ctx.login(SARA, 'Temp#12345', 'employee');
  });

  afterAll(async () => {
    await ctx?.close();
  });

  it('reads every named line with the money it comes to', async () => {
    const res = await sara.get('/api/profile/salary');

    expect(res.status).toBe(200);
    expect(res.body.basicSalary).toBe(8000);
    expect(res.body.components).toEqual([
      {
        name: 'Housing allowance',
        kind: 'EARNING',
        basis: 'FIXED',
        value: 1000,
        amount: 1000,
        detail: '',
      },
      {
        name: 'Social insurance',
        kind: 'DEDUCTION',
        basis: 'PERCENT_OF_BASIC',
        value: 11,
        amount: 880,
        detail: '11% of basic',
      },
      {
        name: 'Loan',
        kind: 'DEDUCTION',
        basis: 'FIXED',
        value: 500,
        amount: 500,
        detail: '',
      },
    ]);
    expect(res.body.earnings).toBe(1000);
    expect(res.body.deductions).toBe(1380);
    expect(res.body.netSalary).toBe(7620);
  });

  it('re-prices the percentage lines when the basic salary changes', async () => {
    const update = await admin
      .put(`/api/employees/${employeeId}`)
      .send({ basicSalary: 10000 });
    expect(update.status).toBe(200);

    const res = await sara.get('/api/profile/salary');
    expect(res.body.netSalary).toBe(9400);
    expect(res.body.components[1].amount).toBe(1100);
  });

  it('records the lines in the audit log, not just a total', async () => {
    await admin.put(`/api/employees/${employeeId}`).send({
      components: [
        { name: 'Housing allowance', kind: 'EARNING', basis: 'FIXED', value: 1200 },
        {
          name: 'Social insurance',
          kind: 'DEDUCTION',
          basis: 'PERCENT_OF_BASIC',
          value: 11,
        },
        { name: 'Loan', kind: 'DEDUCTION', basis: 'FIXED', value: 500 },
      ],
    });

    const logs = await admin.get('/api/audit-logs?action=SALARY_UPDATED');
    const entry = logs.body.data.find(
      (log: { targetLabel: string }) => log.targetLabel === 'Sara Employee',
    );

    expect(entry.changes).toEqual([
      {
        field: 'components',
        from: 'Housing allowance +1000, Social insurance -11%, Loan -500',
        to: 'Housing allowance +1200, Social insurance -11%, Loan -500',
      },
    ]);
  });

  it('gives each line its own row on the payslip', async () => {
    const res = await admin
      .post('/api/payslips')
      .send({ employeeId, month: 8, year: 2026 });

    expect(res.status).toBe(201);
    expect(res.body.data.earningLines).toEqual([
      { label: 'Housing allowance', detail: '', amount: 1200 },
    ]);
    expect(res.body.data.deductionLines).toEqual([
      { label: 'Social insurance', detail: '11% of basic', amount: 1100 },
      { label: 'Loan', detail: '', amount: 500 },
    ]);
    expect(res.body.data.netSalary).toBe(9600);
  });

  it('refuses a component with no name and a percentage above a hundred', async () => {
    const nameless = await admin.put(`/api/employees/${employeeId}`).send({
      components: [{ name: '  ', kind: 'DEDUCTION', basis: 'FIXED', value: 10 }],
    });
    expect(nameless.status).toBe(400);

    const tooMuch = await admin.put(`/api/employees/${employeeId}`).send({
      components: [
        { name: 'Tax', kind: 'DEDUCTION', basis: 'PERCENT_OF_BASIC', value: 120 },
      ],
    });
    expect(tooMuch.status).toBe(400);
  });

  it('refuses the two shapes of a salary in one request', async () => {
    const res = await admin.put(`/api/employees/${employeeId}`).send({
      allowances: 500,
      components: [{ name: 'Loan', kind: 'DEDUCTION', basis: 'FIXED', value: 10 }],
    });

    expect(res.status).toBe(400);
  });

  it('reads a salary written before components and converts it once', async () => {
    const connection = ctx.app.get<Connection>(getConnectionToken());
    const created = await admin.post('/api/employees').send(
      employeePayload('omar.legacy@test.local', { firstName: 'Omar' }),
    );
    const legacyId = new Types.ObjectId(String(created.body.employee._id));
    const legacyPath = `/api/employees/${String(legacyId)}/salary`;

    // A record as the app stored it before this change: three plain figures.
    await connection.collection('salaries').deleteMany({ employeeId: legacyId });
    await connection.collection('salaries').insertOne({
      employeeId: legacyId,
      basicSalary: 5000,
      allowances: 500,
      deductions: 200,
    });

    const before = await admin.get(legacyPath);
    expect(
      before.body.components.map((line: { name: string }) => line.name),
    ).toEqual(['Allowances', 'Deductions on record']);
    expect(before.body.netSalary).toBe(5300);

    const migration = ctx.app.get(SalaryComponentsMigration);
    expect(await migration.run()).toBe(1);

    const stored = await connection
      .collection('salaries')
      .findOne({ employeeId: legacyId });
    expect(stored?.allowances).toBeUndefined();
    expect(stored?.deductions).toBeUndefined();
    expect(stored?.components).toEqual([
      { name: 'Allowances', kind: 'EARNING', basis: 'FIXED', value: 500 },
      {
        name: 'Deductions on record',
        kind: 'DEDUCTION',
        basis: 'FIXED',
        value: 200,
      },
    ]);

    const after = await admin.get(legacyPath);
    expect(after.body.netSalary).toBe(5300);
    // Running it again finds nothing left to do.
    expect(await migration.run()).toBe(0);
  });
});
