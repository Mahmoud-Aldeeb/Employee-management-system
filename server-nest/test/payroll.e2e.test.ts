import { getModelToken } from '@nestjs/mongoose';
import mongoose, { type Model } from 'mongoose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Attendance } from '../src/attendance/schemas/attendance.schema.js';
import { AuditLog } from '../src/audit/schemas/audit-log.schema.js';
import { AuditAction } from '../src/audit/audit.types.js';
import { AttendanceStatus } from '../src/common/enums/attendance-status.enum.js';
import { LatenessPolicy } from '../src/common/enums/lateness-policy.enum.js';
import { AdminPermission } from '../src/common/enums/admin-permission.enum.js';
import { Role } from '../src/common/enums/role.enum.js';
import { Notification } from '../src/notifications/schemas/notification.schema.js';
import { User } from '../src/users/schemas/user.schema.js';
import { employeePayload } from './utils/factories.js';
import { createTestContext } from './utils/test-app.js';
import { readZipEntries } from './utils/zip.js';

const OWNER = { email: 'owner.payroll@test.local', password: 'Owner#12345' };
const PAYROLL = { email: 'payroll@test.local', password: 'Payroll#12345' };
const VIEWER = { email: 'viewer.payroll@test.local', password: 'Viewer#12345' };
const LIMITED = { email: 'limited.payroll@test.local', password: 'Limited#12345' };

const SARA = employeePayload('sara.payroll@test.local', {
  firstName: 'Sara',
  lastName: 'Ali',
  basicSalary: 6000,
  allowances: 600,
  deductions: 300,
});
const OMAR = employeePayload('omar.payroll@test.local', {
  firstName: 'Omar',
  lastName: 'Hassan',
  basicSalary: 3000,
  allowances: 0,
  deductions: 0,
});
const NEWCOMER = employeePayload('new.payroll@test.local', {
  firstName: 'Nour',
  lastName: 'Sami',
  joinDate: '2027-01-04',
});

const NOVEMBER = { month: 11, year: 2026 };

/** A Cairo wall-clock time, as the app stores an instant. */
function cairo(hour: number, minute: number) {
  return new Date(Date.UTC(2026, 10, 4, hour - 2, minute));
}

function day(dayOfMonth: number) {
  return new Date(Date.UTC(2026, 10, dayOfMonth));
}

const settingsBody = (overrides: Record<string, unknown> = {}) => ({
  companyName: 'Northwind Trading',
  currency: 'EGP',
  workdayStart: '09:00',
  workdayEnd: '17:00',
  lateGraceMinutes: 0,
  weekendDays: [5, 6],
  departments: ['Engineering', 'Finance'],
  ...overrides,
});

describe('Payroll', () => {
  let ctx: Awaited<ReturnType<typeof createTestContext>>;
  let owner: Awaited<ReturnType<typeof ctx.login>>;
  let payrollAdmin: Awaited<ReturnType<typeof ctx.login>>;
  let viewer: Awaited<ReturnType<typeof ctx.login>>;
  let limited: Awaited<ReturnType<typeof ctx.login>>;
  let sara: Awaited<ReturnType<typeof ctx.login>>;
  let omar: Awaited<ReturnType<typeof ctx.login>>;

  const ids: Record<string, string> = {};

  beforeAll(async () => {
    ctx = await createTestContext();
    await ctx.createUser(OWNER.email, OWNER.password, Role.ADMIN);
    await ctx.createUser(PAYROLL.email, PAYROLL.password, Role.ADMIN, {
      isOwnerAdmin: false,
      permissions: [
        AdminPermission.RUN_PAYROLL,
        AdminPermission.VIEW_SALARIES,
      ],
    });
    await ctx.createUser(VIEWER.email, VIEWER.password, Role.ADMIN, {
      isOwnerAdmin: false,
      permissions: [AdminPermission.VIEW_SALARIES],
    });
    await ctx.createUser(LIMITED.email, LIMITED.password, Role.ADMIN, {
      isOwnerAdmin: false,
      permissions: [],
    });

    owner = await ctx.login(OWNER.email, OWNER.password, 'admin');
    payrollAdmin = await ctx.login(PAYROLL.email, PAYROLL.password, 'admin');
    viewer = await ctx.login(VIEWER.email, VIEWER.password, 'admin');
    limited = await ctx.login(LIMITED.email, LIMITED.password, 'admin');

    for (const payload of [SARA, OMAR, NEWCOMER]) {
      const res = await owner.post('/api/employees').send(payload);
      expect(res.status, JSON.stringify(res.body)).toBe(201);
      ids[payload.email] = res.body.employee._id;
    }

    sara = await ctx.login(SARA.email, SARA.password, 'employee');
    omar = await ctx.login(OMAR.email, OMAR.password, 'employee');

    const attendance = ctx.app.get<Model<Attendance>>(
      getModelToken(Attendance.name),
    );
    const saraId = new mongoose.Types.ObjectId(ids[SARA.email]);

    await attendance.create([
      { employeeId: saraId, date: day(2), status: AttendanceStatus.ABSENT },
      { employeeId: saraId, date: day(3), status: AttendanceStatus.ABSENT },
      {
        employeeId: saraId,
        date: day(4),
        status: AttendanceStatus.LATE,
        checkIn: cairo(9, 45),
      },
      {
        employeeId: saraId,
        date: day(5),
        status: AttendanceStatus.LATE,
        checkIn: cairo(9, 45),
      },
      {
        employeeId: saraId,
        date: day(8),
        status: AttendanceStatus.LATE,
        checkIn: cairo(9, 45),
      },
      {
        employeeId: saraId,
        date: day(9),
        status: AttendanceStatus.PRESENT,
        checkIn: cairo(8, 55),
      },
    ]);
  });

  afterAll(async () => {
    await ctx?.close();
  });

  const saveSettings = (overrides: Record<string, unknown> = {}) =>
    owner.put('/api/company-settings').send(settingsBody(overrides));

  const preview = (agent: typeof owner, query = NOVEMBER) =>
    agent.get('/api/payroll/preview').query(query);

  const lineOf = (body: { lines: Array<Record<string, unknown>> }, name: string) =>
    body.lines.find((line) => line.firstName === name)!;

  it('keeps the numbers of a payslip typed by hand when nothing is configured', async () => {
    const res = await preview(viewer);

    expect(res.status).toBe(200);
    const saraLine = lineOf(res.body, 'Sara');
    expect(saraLine.status).toBe('ready');
    expect(saraLine.absentDays).toBe(2);
    expect(saraLine.lateDays).toBe(3);
    expect(saraLine.lateMinutes).toBe(135);
    expect(saraLine.absenceDeduction).toBe(0);
    expect(saraLine.latenessDeduction).toBe(0);
    expect(saraLine.deductions).toBe(300);
    expect(saraLine.netSalary).toBe(6300);
  });

  it('leaves out an employee the month does not cover', async () => {
    const res = await preview(viewer);
    const newcomer = lineOf(res.body, 'Nour');

    expect(newcomer.status).toBe('skipped');
    expect(newcomer.skipReason).toBe('Joined after this month');
    expect(res.body.totals.skipped).toBe(1);
  });

  it('charges absence and lateness from the company settings', async () => {
    const saved = await saveSettings({
      absencePayDays: 1,
      latenessPolicy: LatenessPolicy.PER_LATE_DAY,
      latenessPayDays: 0.5,
      payrollDaysPerMonth: 30,
    });
    expect(saved.status, JSON.stringify(saved.body)).toBe(200);

    const res = await preview(viewer);
    const saraLine = lineOf(res.body, 'Sara');

    // $200 a day: 2 absent days cost $400, 3 late days at half a day cost $300.
    expect(saraLine.absenceDeduction).toBe(400);
    expect(saraLine.latenessDeduction).toBe(300);
    expect(saraLine.deductions).toBe(1000);
    expect(saraLine.netSalary).toBe(5600);
    expect(saraLine.deductionLines).toHaveLength(3);
  });

  it('charges lateness pro rata when the settings say so', async () => {
    await saveSettings({
      absencePayDays: 1,
      latenessPolicy: LatenessPolicy.PRORATED,
      latenessPayDays: 0,
      payrollDaysPerMonth: 30,
    });

    const res = await preview(viewer);
    const saraLine = lineOf(res.body, 'Sara');

    // 135 minutes late of a 480-minute day, at $200 a day.
    expect(saraLine.latenessDeduction).toBe(56.25);
    // $6,600 gross, less $300 on record, $400 for two absences, $56.25 late.
    expect(saraLine.netSalary).toBe(5843.75);
  });

  it('prices a month by the days the company works when that is the basis', async () => {
    await saveSettings({
      absencePayDays: 1,
      latenessPolicy: LatenessPolicy.NONE,
      latenessPayDays: 0,
      payrollMonthBasis: 'WORKING_DAYS',
    });

    const res = await preview(viewer);

    // November 2026: 30 days, four Fridays and Saturdays off, no holidays.
    expect(res.body.rules.payrollDaysPerMonth).toBe(22);
    // $6,000 over 22 days is $272.73 a day, so two absent days cost $545.45.
    expect(lineOf(res.body, 'Sara').absenceDeduction).toBe(545.45);

    await saveSettings({ payrollMonthBasis: 'FIXED_DAYS' });

    const fixed = await preview(viewer);
    expect(fixed.body.rules.payrollDaysPerMonth).toBe(30);
    expect(lineOf(fixed.body, 'Sara').absenceDeduction).toBe(400);
  });

  it('refuses a payroll figure it cannot stand behind', async () => {
    expect((await saveSettings({ latenessPolicy: 'SOMETIMES' })).status).toBe(400);
    expect((await saveSettings({ payrollDaysPerMonth: 0 })).status).toBe(400);
    expect((await saveSettings({ payrollMonthBasis: 'SOMETIMES' })).status).toBe(
      400,
    );
    expect((await saveSettings({ absencePayDays: -1 })).status).toBe(400);
  });

  it('keeps payroll behind the payroll permissions', async () => {
    expect((await preview(limited)).status).toBe(403);
    expect((await preview(sara)).status).toBe(403);

    const run = await viewer.post('/api/payroll/run').send(NOVEMBER);
    expect(run.status).toBe(403);

    const exportAsEmployee = await sara.get('/api/payroll/export').query(NOVEMBER);
    expect(exportAsEmployee.status).toBe(403);
  });

  it('validates the month it is asked about', async () => {
    expect((await preview(viewer, { month: 13, year: 2026 })).status).toBe(400);
    expect((await preview(viewer, { month: 11, year: 1999 })).status).toBe(400);
    expect((await preview(viewer, { month: 11 } as never)).status).toBe(400);
  });

  it('writes one payslip per eligible employee in a single run', async () => {
    await saveSettings({
      absencePayDays: 1,
      latenessPolicy: LatenessPolicy.PER_LATE_DAY,
      latenessPayDays: 0.5,
      payrollDaysPerMonth: 30,
    });

    const res = await payrollAdmin.post('/api/payroll/run').send(NOVEMBER);

    expect(res.status, JSON.stringify(res.body)).toBe(201);
    expect(res.body.created).toBe(2);
    expect(res.body.alreadyIssued).toBe(0);
    expect(res.body.skipped).toBe(1);
    expect(res.body.period).toBe('11/2026');
  });

  it('shows the run as issued and leaves decided payslips alone on a re-run', async () => {
    const before = await owner.get('/api/payslips');
    expect(before.body.data).toHaveLength(2);

    const again = await payrollAdmin.post('/api/payroll/run').send(NOVEMBER);
    expect(again.status).toBe(201);
    expect(again.body.created).toBe(0);
    expect(again.body.alreadyIssued).toBe(2);

    // A salary edited after the run does not rewrite the payslip.
    await owner
      .patch(`/api/employees/${ids[SARA.email]}`)
      .send({ basicSalary: 9999 });

    const third = await payrollAdmin.post('/api/payroll/run').send(NOVEMBER);
    expect(third.body.created).toBe(0);

    const after = await owner.get('/api/payslips');
    expect(after.body.data).toHaveLength(2);

    const saraPayslip = after.body.data.find(
      (payslip: { employee: { firstName: string } }) =>
        payslip.employee.firstName === 'Sara',
    );
    expect(saraPayslip.netSalary).toBe(5600);
    expect(saraPayslip.deductions).toBe(1000);
    expect(saraPayslip.source).toBe('payroll-run');
    expect(saraPayslip.deductionLines).toHaveLength(3);
  });

  it('records the run in the audit log and notifies the employees', async () => {
    const audit = ctx.app.get<Model<AuditLog>>(getModelToken(AuditLog.name));
    const runs = await audit.find({ action: AuditAction.PAYROLL_RUN }).lean();

    expect(runs).toHaveLength(1);
    expect(runs[0].targetLabel).toBe('Payroll 11/2026');

    const users = ctx.app.get<Model<User>>(getModelToken(User.name));
    const saraUser = await users.findOne({ email: SARA.email }).lean();
    const notifications = ctx.app.get<Model<Notification>>(
      getModelToken(Notification.name),
    );
    const sent = await notifications.countDocuments({
      userId: saraUser!._id,
      type: 'PAYSLIP_ISSUED',
    });

    expect(sent).toBe(1);
  });

  it('lets the employee download their own payslip as a PDF', async () => {
    const list = await sara.get('/api/payslips');
    expect(list.body.data).toHaveLength(1);
    const payslipId = list.body.data[0]._id;

    const pdf = await sara.get(`/api/payslips/${payslipId}/pdf`);
    expect(pdf.status).toBe(200);
    expect(pdf.headers['content-type']).toContain('application/pdf');
    expect(pdf.headers['content-disposition']).toContain(
      'payslip-sara-ali-11-2026.pdf',
    );
    expect((pdf.body as Buffer).subarray(0, 5).toString()).toBe('%PDF-');

    expect((await omar.get(`/api/payslips/${payslipId}/pdf`)).status).toBe(404);
    expect((await viewer.get(`/api/payslips/${payslipId}/pdf`)).status).toBe(200);
    expect((await limited.get(`/api/payslips/${payslipId}/pdf`)).status).toBe(
      404,
    );
  });

  it('exports the month as one Excel sheet with a total row', async () => {
    const res = await viewer
      .get('/api/payroll/export')
      .query(NOVEMBER)
      .buffer(true)
      .parse((response, done) => {
        const chunks: Buffer[] = [];
        response.on('data', (chunk: Buffer) => chunks.push(chunk));
        response.on('end', () => done(null, Buffer.concat(chunks)));
      });

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('spreadsheetml');
    expect(res.headers['content-disposition']).toContain('payroll-2026-11.xlsx');

    const entries = readZipEntries(res.body as Buffer);
    const sheet = entries.get('xl/worksheets/sheet1.xml')!.toString();

    expect(sheet).toContain('Sara Ali');
    expect(sheet).toContain('Omar Hassan');
    expect(sheet).toContain('Skipped: Joined after this month');
    expect(sheet).toContain('>Total<');
    expect(sheet).toContain('<v>5600</v>');
  });

  it('pays a month from the day someone joined it', async () => {
    const joined = employeePayload('joined.payroll@test.local', {
      firstName: 'Mona',
      lastName: 'Fathy',
      basicSalary: 4500,
      allowances: 600,
      deductions: 0,
      joinDate: '2026-11-15',
    });
    const created = await owner.post('/api/employees').send(joined);
    expect(created.status, JSON.stringify(created.body)).toBe(201);

    const res = await preview(viewer);
    const line = lineOf(res.body, 'Mona');

    // November 2026: 16 of its 30 days, at 4,500 / 30 = 150 a day, and the
    // allowance is paid for the same 16 days.
    expect(line).toMatchObject({
      basicSalary: 4500,
      paidBasicSalary: 2400,
      paidDays: 16,
      basisDays: 30,
      prorated: true,
      earnings: 320,
      netSalary: 2720,
    });
  });
});
