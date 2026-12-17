import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Role } from '../src/common/enums/role.enum.js';
import { employeePayload } from './utils/factories.js';
import { createTestContext } from './utils/test-app.js';
import { readZipEntries } from './utils/zip.js';

const ADMIN = { email: 'admin@test.local', password: 'Admin#12345' };
const ALICE = employeePayload('alice@test.local');
const BOB = employeePayload('bob@test.local');

describe('Payslips', () => {
  let ctx: Awaited<ReturnType<typeof createTestContext>>;
  let admin: Awaited<ReturnType<typeof ctx.login>>;
  let alice: Awaited<ReturnType<typeof ctx.login>>;
  let bob: Awaited<ReturnType<typeof ctx.login>>;
  let aliceEmployeeId: string;
  let alicePayslipId: string;

  beforeAll(async () => {
    ctx = await createTestContext();
    await ctx.createUser(ADMIN.email, ADMIN.password, Role.ADMIN);
    admin = await ctx.login(ADMIN.email, ADMIN.password, 'admin');

    const aliceRes = await admin.post('/api/employees').send(ALICE);
    aliceEmployeeId = aliceRes.body.employee._id;
    await admin.post('/api/employees').send(BOB);

    alice = await ctx.login(ALICE.email, ALICE.password, 'employee');
    bob = await ctx.login(BOB.email, BOB.password, 'employee');
  });

  afterAll(async () => {
    await ctx?.close();
  });

  const payslipFor = (overrides: Record<string, unknown> = {}) => ({
    employeeId: aliceEmployeeId,
    month: 11,
    year: 2026,
    basicSalary: 5000,
    allowances: 500,
    deductions: 200,
    ...overrides,
  });

  /** The export as the bytes a spreadsheet reader would get. */
  async function downloadSheet(
    agent: Awaited<ReturnType<typeof ctx.login>>,
    query: Record<string, string> = {},
  ) {
    return agent
      .get('/api/payslips/export')
      .query(query)
      .buffer(true)
      .parse((response, done) => {
        const chunks: Buffer[] = [];
        response.on('data', (chunk: Buffer) => chunks.push(chunk));
        response.on('end', () => done(null, Buffer.concat(chunks)));
      });
  }

  /** The sheet as XML, and how many rows it holds. */
  function sheetIn(res: { body: unknown }) {
    const xml = readZipEntries(res.body as Buffer)
      .get('xl/worksheets/sheet1.xml')!
      .toString();

    return { xml, rows: (xml.match(/<row r="/g) ?? []).length };
  }

  it('lets only admins create payslips', async () => {
    const res = await alice.post('/api/payslips').send(payslipFor());

    expect(res.status).toBe(403);
  });

  it('calculates the net salary on the server', async () => {
    const res = await admin
      .post('/api/payslips')
      .send(payslipFor({ netSalary: 999999 }));
    expect(res.status).toBe(400);

    const ok = await admin.post('/api/payslips').send(payslipFor());
    expect(ok.status).toBe(201);
    expect(ok.body.data.netSalary).toBe(5300);
    alicePayslipId = ok.body.data._id;
  });

  it('rejects a duplicate payslip for the same month', async () => {
    const res = await admin.post('/api/payslips').send(payslipFor());

    expect(res.status).toBe(400);
    expect(res.body.error).toContain('already exists');
  });

  it('validates the payload and the employee', async () => {
    const badMonth = await admin
      .post('/api/payslips')
      .send(payslipFor({ month: 13 }));
    expect(badMonth.status).toBe(400);

    const unknownEmployee = await admin
      .post('/api/payslips')
      .send(payslipFor({ employeeId: '64b7f0c2e1d3a4b5c6d7e8f9', month: 10 }));
    expect(unknownEmployee.status).toBe(404);
  });

  it('accepts a payslip with a zero basic salary', async () => {
    const res = await admin
      .post('/api/payslips')
      .send(
        payslipFor({ month: 9, basicSalary: 0, allowances: 0, deductions: 0 }),
      );

    expect(res.status).toBe(201);
    expect(res.body.data.netSalary).toBe(0);
  });

  it('shows an employee only their own payslips', async () => {
    const aliceList = await alice.get('/api/payslips');
    expect(aliceList.status).toBe(200);
    expect(aliceList.body.data.length).toBeGreaterThan(0);

    const bobList = await bob.get('/api/payslips');
    expect(bobList.status).toBe(200);
    expect(bobList.body.data).toHaveLength(0);

    const adminList = await admin.get('/api/payslips');
    expect(adminList.body.data.length).toBe(aliceList.body.data.length);
  });

  it("does not let an employee read someone else's payslip", async () => {
    const own = await alice.get(`/api/payslips/${alicePayslipId}`);
    expect(own.status).toBe(200);
    expect(own.body.netSalary).toBe(5300);

    const foreign = await bob.get(`/api/payslips/${alicePayslipId}`);
    expect(foreign.status).toBe(404);

    const asAdmin = await admin.get(`/api/payslips/${alicePayslipId}`);
    expect(asAdmin.status).toBe(200);

    const anonymous = await request(ctx.server).get(
      `/api/payslips/${alicePayslipId}`,
    );
    expect(anonymous.status).toBe(401);
  });

  it('exports the list as one Excel sheet with a header row', async () => {
    const res = await downloadSheet(admin);

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('spreadsheetml');
    expect(res.headers['content-disposition']).toMatch(
      /payslips-\d{4}-\d{2}-\d{2}\.xlsx/,
    );

    const { xml, rows } = sheetIn(res);
    // The header, then alice's two payslips (11/2026 and 9/2026).
    expect(rows).toBe(3);
    expect(xml).toContain('>Employee First Name<');
    expect(xml).toContain('>Net Salary<');
    // The period and the amounts are numbers, not text: newest first, so the
    // September payslip is the first row and the November one the second.
    expect(xml).toContain('<c r="C2"><v>9</v></c>');
    expect(xml).toContain('<c r="H3" s="2"><v>5300</v></c>');
  });

  it('exports only the payslips the list would show', async () => {
    const mona = employeePayload('mona@test.local', {
      firstName: 'Mona',
      lastName: 'Saleh',
    });
    const created = await admin.post('/api/employees').send(mona);
    await admin.post('/api/payslips').send({
      employeeId: created.body.employee._id,
      month: 10,
      year: 2026,
      basicSalary: 4000,
      allowances: 0,
      deductions: 0,
    });

    const asAdmin = sheetIn(await downloadSheet(admin));
    expect(asAdmin.rows).toBe(4);
    expect(asAdmin.xml).toContain('Mona');

    const searched = sheetIn(await downloadSheet(admin, { search: 'mona' }));
    expect(searched.rows).toBe(2);
    expect(searched.xml).toContain('Mona');
    expect(searched.xml).not.toContain('Test');

    const own = sheetIn(await downloadSheet(alice));
    expect(own.rows).toBe(3);
    expect(own.xml).toContain('Test');
    expect(own.xml).not.toContain('Mona');

    const empty = sheetIn(await downloadSheet(bob));
    expect(empty.rows).toBe(1);
    expect(empty.xml).toContain('>Employee First Name<');
  });

  it('keeps the export behind the sign-in the list needs', async () => {
    const anonymous = await request(ctx.server).get('/api/payslips/export');

    expect(anonymous.status).toBe(401);
  });
});
