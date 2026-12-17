import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Role } from '../src/common/enums/role.enum.js';
import { employeePayload } from './utils/factories.js';
import { createTestContext } from './utils/test-app.js';

const ADMIN = { email: 'owner.pdf@test.local', password: 'Owner#12345' };
const SARA = employeePayload('sara.pdf@test.local', {
  firstName: 'Sara',
  lastName: 'Ali',
  basicSalary: 6000,
  allowances: 600,
  deductions: 300,
});
const BOB = employeePayload('bob.pdf@test.local');
const ARABIC = employeePayload('mohamed.pdf@test.local', {
  firstName: 'محمد',
  lastName: 'علي',
  position: 'محاسب',
});

/** Everything between `stream` and `endstream`: the page the reader draws. */
function contentStream(pdf: Buffer) {
  const text = pdf.toString('latin1');
  const start = text.indexOf('stream\n') + 'stream\n'.length;
  return text.slice(start, text.indexOf('\nendstream'));
}

/** The x the text is placed at, from the `Tm` that positions it. */
function placedAt(pdf: Buffer, value: string) {
  const match = new RegExp(
    `1 0 0 1 ([\\d.]+) [\\d.]+ Tm \\(${value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\) Tj`,
  ).exec(contentStream(pdf));
  return match ? Number(match[1]) : null;
}

describe('Payslip PDF', () => {
  let ctx: Awaited<ReturnType<typeof createTestContext>>;
  let admin: Awaited<ReturnType<typeof ctx.login>>;
  let sara: Awaited<ReturnType<typeof ctx.login>>;
  let bob: Awaited<ReturnType<typeof ctx.login>>;
  let payslipId: string;
  let arabicPayslipId: string;

  beforeAll(async () => {
    ctx = await createTestContext();
    await ctx.createUser(ADMIN.email, ADMIN.password, Role.ADMIN);
    admin = await ctx.login(ADMIN.email, ADMIN.password, 'admin');

    const created = await admin.post('/api/employees').send(SARA);
    const employeeId = created.body.employee._id;
    await admin.post('/api/employees').send(BOB);
    const arabic = await admin.post('/api/employees').send(ARABIC);

    sara = await ctx.login(SARA.email, SARA.password, 'employee');
    bob = await ctx.login(BOB.email, BOB.password, 'employee');

    const payslip = await admin.post('/api/payslips').send({
      employeeId,
      month: 11,
      year: 2026,
      basicSalary: 6000,
      allowances: 600,
      deductions: 300,
    });
    expect(payslip.status).toBe(201);
    payslipId = payslip.body.data._id;

    const arabicPayslip = await admin.post('/api/payslips').send({
      employeeId: arabic.body.employee._id,
      month: 11,
      year: 2026,
      basicSalary: 5000,
      allowances: 500,
      deductions: 200,
    });
    expect(arabicPayslip.status).toBe(201);
    arabicPayslipId = arabicPayslip.body.data._id;
  });

  afterAll(async () => {
    await ctx?.close();
  });

  it('streams a complete PDF for the owner admin', async () => {
    const res = await admin.get(`/api/payslips/${payslipId}/pdf`).buffer(true);
    const pdf = res.body as Buffer;

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('application/pdf');
    expect(res.headers['content-disposition']).toContain(
      'payslip-sara-ali-11-2026.pdf',
    );
    expect(res.headers['cache-control']).toContain('no-store');
    expect(Number(res.headers['content-length'])).toBe(pdf.length);

    const text = pdf.toString('latin1');
    expect(text.startsWith('%PDF-1.4\n')).toBe(true);
    expect(text.endsWith('%%EOF\n')).toBe(true);
    expect(text).toContain('trailer\n<< /Size 7 /Root 1 0 R >>');
  });

  it('states the length of every content stream in bytes', async () => {
    const res = await admin.get(`/api/payslips/${payslipId}/pdf`).buffer(true);
    const text = (res.body as Buffer).toString('latin1');
    const declared = Number(/\/Length (\d+) >>\nstream\n/.exec(text)![1]);

    expect(Buffer.byteLength(contentStream(res.body as Buffer), 'latin1')).toBe(
      declared,
    );
  });

  it('puts every figure on the page, in the amount column', async () => {
    const res = await admin.get(`/api/payslips/${payslipId}/pdf`).buffer(true);
    const pdf = res.body as Buffer;

    for (const label of ['Basic salary', 'Allowances', 'Total deductions', 'NET PAY']) {
      expect(contentStream(pdf)).toContain(label);
    }

    // The amounts are drawn in the amount column, not pushed off the page.
    for (const amount of [
      'EGP 6,000.00',
      '+ EGP 600.00',
      '- EGP 300.00',
      'EGP 6,300.00',
    ]) {
      const x = placedAt(pdf, amount);
      expect(x, `amount ${amount} is drawn`).not.toBeNull();
      expect(x!).toBeGreaterThan(400);
      expect(x!).toBeLessThan(539);
    }
  });

  it('refuses the PDF when the slip holds letters the writer cannot draw', async () => {
    const res = await admin.get(`/api/payslips/${arabicPayslipId}/pdf`);

    expect(res.status).toBe(400);
    expect(res.body.error).toContain('محمد');
    expect(res.body.error).toContain('not Latin text');
    expect(res.body.error).toContain('Print');
  });

  it('lets the employee download their own payslip, and nobody else', async () => {
    const own = await sara.get(`/api/payslips/${payslipId}/pdf`).buffer(true);
    expect(own.status).toBe(200);
    expect((own.body as Buffer).toString('latin1').startsWith('%PDF-1.4')).toBe(true);

    const foreign = await bob.get(`/api/payslips/${payslipId}/pdf`).buffer(true);
    expect(foreign.status).toBe(404);

    const anonymous = await request(ctx.server).get(
      `/api/payslips/${payslipId}/pdf`,
    );
    expect(anonymous.status).toBe(401);
  });
});
