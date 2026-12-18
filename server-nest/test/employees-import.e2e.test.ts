import { getModelToken } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AdminPermission } from '../src/common/enums/admin-permission.enum.js';
import { Role } from '../src/common/enums/role.enum.js';
import { Employee } from '../src/employees/schemas/employee.schema.js';
import { readXlsxSheet } from '../src/employees/import/xlsx-reader.js';
import { buildXlsx } from '../src/payroll/xlsx.js';
import { listAll } from './utils/pagination.js';
import { createTestContext } from './utils/test-app.js';

const ADMIN = { email: 'admin@test.local', password: 'Admin#12345' };
const SHEET_TYPE =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

const HEADERS = [
  'First name',
  'Last name',
  'Work email',
  'Phone',
  'Staff number',
  'Position',
  'Department',
  'Join date',
  'Basic salary',
  'Manager email',
];

function staffRow(overrides: Record<string, string> = {}) {
  const base: Record<string, string> = {
    'First name': 'Mona',
    'Last name': 'Hassan',
    'Work email': 'mona@test.local',
    Phone: '01000000000',
    Position: 'Developer',
    'Staff number': '',
    Department: 'Engineering',
    'Join date': '2026-01-15',
    'Basic salary': '5000',
    'Manager email': '',
    ...overrides,
  };
  return HEADERS.map((header) => base[header]);
}

function sheet(rows: string[][], headers: string[] = HEADERS) {
  return buildXlsx({
    name: 'Employees',
    rows: [
      { bold: true, cells: headers.map((header) => ({ value: header })) },
      ...rows.map((cells) => ({
        cells: cells.map((value) => ({ value })),
      })),
    ],
  });
}

interface ImportRowView {
  rowNumber: number;
  values: { email: string; managerEmail: string; department: string };
  errors: string[];
}

interface PreviewBody {
  batchId: string;
  canInvite: boolean;
  rows: ImportRowView[];
  summary: { rows: number; ready: number; blocked: number };
}

describe('Employee import', () => {
  let ctx: Awaited<ReturnType<typeof createTestContext>>;
  let admin: Awaited<ReturnType<typeof ctx.login>>;
  let employees: Model<Employee>;

  const upload = (file: Buffer, name = 'staff.xlsx') =>
    admin
      .post('/api/employees/import/preview')
      .attach('file', file, { filename: name, contentType: SHEET_TYPE });

  const preview = async (rows: string[][], headers?: string[]) => {
    const res = await upload(sheet(rows, headers));
    expect(res.status).toBe(200);
    return res.body as PreviewBody;
  };

  const commit = (batchId: string, extra: Record<string, unknown> = {}) =>
    admin
      .post('/api/employees/import/commit')
      .send({ batchId, ...extra });

  const count = () => employees.countDocuments({}).exec();

  beforeAll(async () => {
    ctx = await createTestContext();
    await ctx.createUser(ADMIN.email, ADMIN.password, Role.ADMIN);
    admin = await ctx.login(ADMIN.email, ADMIN.password, 'admin');
    employees = ctx.app.get<Model<Employee>>(getModelToken(Employee.name));
  });

  afterAll(async () => {
    await ctx?.close();
  });

  it('previews a sheet without writing anything', async () => {
    const before = await count();
    const events = ctx.events.length;

    const body = await preview([staffRow()]);

    expect(body.summary).toEqual({ rows: 1, ready: 1, blocked: 0 });
    expect(body.rows[0].values.email).toBe('mona@test.local');
    expect(body.canInvite).toBe(true);
    expect(await count()).toBe(before);
    expect(ctx.events).toHaveLength(events);
  });

  it('says what is wrong with a row and writes nothing when one is wrong', async () => {
    const before = await count();
    const body = await preview([
      staffRow({ 'Work email': 'good@test.local' }),
      staffRow({ 'Work email': 'bad@test.local', Department: 'Legal' }),
    ]);

    expect(body.summary).toEqual({ rows: 2, ready: 1, blocked: 1 });
    expect(body.rows[1].errors).toEqual([
      '"Legal" is not a department. Use one of: Engineering, Human Resources, Marketing, Sales, Finance, Operations, IT Support, Customer Success, Product Management, Design',
    ]);

    const refused = await commit(body.batchId);
    expect(refused.status).toBe(409);
    expect(refused.body.error).toContain('Nothing was imported');
    expect(await count()).toBe(before);
  });

  it('imports the sheet on the second click and invites each employee', async () => {
    const before = await count();
    const body = await preview([
      staffRow({ 'Work email': 'imported.one@test.local', 'First name': 'Nour' }),
      staffRow({ 'Work email': 'imported.two@test.local', 'First name': 'Omar' }),
    ]);
    const eventsBefore = ctx.events.length;

    const done = await commit(body.batchId);

    expect(done.status).toBe(200);
    expect(done.body).toMatchObject({ created: 2, invitations: { queued: 2, failed: 0 } });
    expect(await count()).toBe(before + 2);

    const invites = ctx.events
      .slice(eventsBefore)
      .filter((event) => event.name === 'auth/invite.requested');
    expect(invites).toHaveLength(2);

    const rows = await listAll<{ email: string; basicSalary: number; user: { invitedAt: string | null } }>(
      admin,
      '/api/employees',
    );
    const imported = rows.find((row) => row.email === 'imported.one@test.local');
    expect(imported?.basicSalary).toBe(5000);
    expect(imported?.user.invitedAt).toBeTruthy();
  });

  it('does not import the same sheet twice', async () => {
    const body = await preview([
      staffRow({ 'Work email': 'once.only@test.local' }),
    ]);
    await commit(body.batchId);
    const after = await count();

    const again = await commit(body.batchId);

    expect(again.status).toBe(200);
    expect(again.body.alreadyCommitted).toBe(true);
    expect(await count()).toBe(after);
  });

  it('refuses the sheet when an email was taken while it was being reviewed', async () => {
    const body = await preview([
      staffRow({ 'Work email': 'taken.later@test.local' }),
    ]);

    const created = await admin.post('/api/employees').send({
      firstName: 'Sara',
      lastName: 'Ali',
      email: 'taken.later@test.local',
      phone: '01000000001',
      position: 'Developer',
      department: 'Engineering',
      joinDate: '2026-01-01',
      password: 'Temp#12345',
    });
    expect(created.status).toBe(201);
    const after = await count();

    const refused = await commit(body.batchId);

    expect(refused.status).toBe(409);
    expect(refused.body.error).toContain('Nothing was imported');
    expect(await count()).toBe(after);
  });

  it('sets the manager from the manager column of the same sheet', async () => {
    const body = await preview([
      staffRow({
        'Work email': 'team.lead@test.local',
        'First name': 'Sara',
        'Last name': 'Lead',
      }),
      staffRow({
        'Work email': 'team.member@test.local',
        'First name': 'Mona',
        'Manager email': 'team.lead@test.local',
      }),
    ]);

    expect(body.rows.flatMap((row) => row.errors)).toEqual([]);
    const done = await commit(body.batchId);
    expect(done.status).toBe(200);

    const rows = await listAll<{ email: string; managerName: string | null }>(
      admin,
      '/api/employees',
    );
    const member = rows.find((row) => row.email === 'team.member@test.local');
    expect(member?.managerName).toBe('Sara Lead');
  });

  it('lets an imported employee report to someone already on the payroll', async () => {
    const lead = await admin.post('/api/employees').send({
      firstName: 'Karim',
      lastName: 'Fouad',
      email: 'karim@test.local',
      phone: '01000000002',
      position: 'Team lead',
      department: 'Engineering',
      joinDate: '2025-06-01',
      password: 'Temp#12345',
    });
    expect(lead.status).toBe(201);

    const body = await preview([
      staffRow({ 'Work email': 'reports.to.karim@test.local', 'Manager email': 'karim@test.local' }),
    ]);
    expect(body.rows[0].errors).toEqual([]);

    const done = await commit(body.batchId);
    expect(done.status).toBe(200);

    const rows = await listAll<{ email: string; managerName: string | null }>(
      admin,
      '/api/employees',
    );
    const member = rows.find((row) => row.email === 'reports.to.karim@test.local');
    expect(member?.managerName).toBe('Karim Fouad');
  });

  it('refuses a manager who is not an employee account', async () => {
    const body = await preview([
      staffRow({ 'Work email': 'under.admin@test.local', 'Manager email': ADMIN.email }),
    ]);

    expect(body.rows[0].errors).toEqual([
      `No active employee has the email "${ADMIN.email}"`,
    ]);
  });

  it('leaves the invitations alone when they are turned off', async () => {
    const body = await preview([
      staffRow({ 'Work email': 'quiet@test.local' }),
    ]);
    const eventsBefore = ctx.events.length;

    const done = await commit(body.batchId, { sendInvitations: false });

    expect(done.status).toBe(200);
    expect(done.body.invitations).toEqual({ queued: 0, failed: 0 });
    expect(ctx.events).toHaveLength(eventsBefore);
  });

  it('names the columns a sheet is missing', async () => {
    const headers = ['First name', 'Last name', 'Work email'];
    const res = await upload(
      sheet([['Mona', 'Hassan', 'missing.columns@test.local']], headers),
    );

    expect(res.status).toBe(400);
    expect(res.body.error).toBe(
      'The sheet is missing these columns: Phone, Position, Join date',
    );
  });

  it('refuses a file that is not a sheet', async () => {
    const res = await upload(Buffer.from('first name,last name'), 'staff.csv');

    expect(res.status).toBe(400);
    expect(res.body.error).toContain('Only .xlsx files can be imported');
  });

  it('serves the template with the columns an import reads', async () => {
    const res = await admin
      .get('/api/employees/import/template')
      .buffer(true)
      .parse((response, done) => {
        const chunks: Buffer[] = [];
        response.on('data', (chunk: Buffer) => chunks.push(chunk));
        response.on('end', () => done(null, Buffer.concat(chunks)));
      });

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain(SHEET_TYPE);
    expect(res.headers['content-disposition']).toContain(
      'employee-import-template.xlsx',
    );

    const headers = readXlsxSheet(res.body as Buffer)[0].cells.map(
      (cell) => cell.text,
    );
    expect(headers).toEqual(HEADERS);
  });

  it('refuses a staff number two rows of the sheet share', async () => {
    const body = await preview([
      staffRow({ 'Staff number': 'HR-1' }),
      staffRow({ 'Work email': 'hassan@test.local', 'Staff number': 'HR-1' }),
    ]);

    expect(body.rows[1].errors).toContain(
      'This staff number is already on row 2',
    );
    expect(body.summary.blocked).toBe(1);
  });

  it('takes the staff number a row carries', async () => {
    const body = await preview([staffRow({ 'Staff number': 'HR-2' })]);
    expect(body.summary.ready).toBe(1);

    await commit(body.batchId);

    const saved = await employees.findOne({ email: 'mona@test.local' }).lean();
    expect(saved?.staffNumber).toBe('HR-2');
  });

  it('refuses an admin who may not change salaries', async () => {
    const email = 'hr@test.local';
    await ctx.createUser(email, 'Hr#12345678', Role.ADMIN, {
      isOwnerAdmin: false,
      permissions: [],
    });
    const hr = await ctx.login(email, 'Hr#12345678', 'admin');

    const res = await hr
      .post('/api/employees/import/preview')
      .attach('file', sheet([staffRow({ 'Work email': 'paid@test.local' })]), {
        filename: 'staff.xlsx',
        contentType: SHEET_TYPE,
      });

    expect(res.status).toBe(400);
    expect(res.body.error).toContain('permission to change salaries');
  });

  it('leaves the import to admins', async () => {
    await ctx.createUser('worker@test.local', 'Work#12345', Role.EMPLOYEE);
    const worker = await ctx.login('worker@test.local', 'Work#12345', 'employee');

    const res = await worker
      .post('/api/employees/import/preview')
      .attach('file', sheet([staffRow({ 'Work email': 'nope@test.local' })]), {
        filename: 'staff.xlsx',
        contentType: SHEET_TYPE,
      });

    expect(res.status).toBe(403);
  });

  it('records the import in the audit log', async () => {
    const body = await preview([
      staffRow({ 'Work email': 'audited@test.local' }),
    ]);
    await commit(body.batchId);

    const audit = await admin.get('/api/audit-logs').query({ limit: 20 });
    expect(audit.status).toBe(200);
    const imported = (audit.body.data as { action: string; targetLabel: string }[]).find(
      (entry) => entry.action === 'EMPLOYEES_IMPORTED',
    );
    expect(imported?.targetLabel).toBe('staff.xlsx');
  });

  it('can grant a new admin the salary permission they need', async () => {
    // The permission the refusal above turned on, so the rule is a permission
    // and not a wall.
    const email = 'hr2@test.local';
    await ctx.createUser(email, 'Hr#12345678', Role.ADMIN, {
      isOwnerAdmin: false,
      permissions: [AdminPermission.VIEW_SALARIES],
    });
    const hr = await ctx.login(email, 'Hr#12345678', 'admin');

    const res = await hr
      .post('/api/employees/import/preview')
      .attach('file', sheet([staffRow({ 'Work email': 'paid.two@test.local' })]), {
        filename: 'staff.xlsx',
        contentType: SHEET_TYPE,
      });

    expect(res.status).toBe(200);
  });
});
