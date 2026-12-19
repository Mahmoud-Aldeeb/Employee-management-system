import { getConnectionToken } from '@nestjs/mongoose';
import type { Connection } from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Role } from '../src/common/enums/role.enum.js';
import {
  DEMO_EMPLOYEE_EMAIL,
  DEMO_EMAIL_DOMAIN,
} from '../src/demo/demo.constants.js';
import { DemoService } from '../src/demo/demo.service.js';
import { employeePayload } from './utils/factories.js';
import { createTestContext } from './utils/test-app.js';

const ADMIN = { email: 'admin@test.local', password: 'Admin#12345' };
const DEMO_STAFF = {
  email: `dana@${DEMO_EMAIL_DOMAIN}`,
  password: 'Dana#12345',
};

const PNG_BYTES = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c6300010000050001',
  'hex',
);

interface DocumentView {
  id: string;
  name: string;
  sizeBytes: number;
}

describe('Documents in the demo', () => {
  let ctx: Awaited<ReturnType<typeof createTestContext>>;
  let admin: Awaited<ReturnType<typeof ctx.login>>;
  let staff: Awaited<ReturnType<typeof ctx.login>>;
  let staffId: string;

  const attach = (
    agent: typeof staff,
    bytes: Buffer,
    name = 'ticket.png',
    mime = 'image/png',
  ) =>
    agent
      .post('/api/documents/mine')
      .field('type', 'OTHER')
      .field('title', 'Demo file')
      .attach('file', bytes, { filename: name, contentType: mime });

  const documents = () =>
    (ctx.app.get(getConnectionToken()) as Connection).collection(
      'employeedocuments',
    );

  const files = () =>
    (ctx.app.get(getConnectionToken()) as Connection).collection(
      'document_files',
    );

  beforeAll(async () => {
    ctx = await createTestContext({ demoMode: true });
    await ctx.createUser(ADMIN.email, ADMIN.password, Role.ADMIN);
    admin = await ctx.login(ADMIN.email, ADMIN.password, 'admin');

    const created = await admin
      .post('/api/employees')
      .send(
        employeePayload(DEMO_STAFF.email, { password: DEMO_STAFF.password }),
      );
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    staffId = created.body.employee._id;

    staff = await ctx.login(DEMO_STAFF.email, DEMO_STAFF.password, 'employee');
  });

  afterAll(async () => {
    await ctx?.close();
  });

  it('lets a demo visitor upload a file and download it back', async () => {
    const res = await attach(staff, PNG_BYTES);

    expect(res.status, JSON.stringify(res.body)).toBe(201);
    expect(res.body.data.name).toBe('ticket.png');

    const file = await staff.get(
      `/api/documents/mine/${res.body.data.id}/file`,
    );
    expect(file.status).toBe(200);
    expect(file.headers['content-type']).toContain('image/png');
    expect(Buffer.from(file.body).equals(PNG_BYTES)).toBe(true);
  });

  it('refuses a demo file over the smaller demo limit', async () => {
    const big = Buffer.concat([PNG_BYTES, Buffer.alloc(3 * 1024 * 1024)]);
    const res = await attach(staff, big, 'big.png');

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Each file must be 2 MB or smaller');
  });

  it('stops a demo employee at three documents', async () => {
    await attach(staff, PNG_BYTES, 'second.png');
    await attach(staff, PNG_BYTES, 'third.png');
    const fourth = await attach(staff, PNG_BYTES, 'fourth.png');

    expect(fourth.status).toBe(400);
    expect(fourth.body.error).toBe(
      'An employee can have at most 3 documents. Delete one first.',
    );
  });

  it('sweeps a demo document older than a day on the next upload', async () => {
    const [oldest] = (await documents()
      .find({})
      .sort({ createdAt: 1 })
      .limit(1)
      .toArray()) as { _id: unknown; storedName: string }[];

    await documents().updateOne(
      { _id: oldest._id },
      { $set: { createdAt: new Date(Date.now() - 25 * 3_600_000) } },
    );
    expect(await files().countDocuments({ name: oldest.storedName })).toBe(1);

    // The demo already holds three files; the sweep runs first and makes room.
    const res = await attach(staff, PNG_BYTES, 'fresh.png');

    expect(res.status, JSON.stringify(res.body)).toBe(201);
    expect(await documents().countDocuments({ _id: oldest._id })).toBe(0);
    expect(await files().countDocuments({ name: oldest.storedName })).toBe(0);
  });

  it('leaves no demo document behind after the nightly rebuild', async () => {
    const demoIds = await documents().find({}).toArray();
    expect(demoIds.length).toBeGreaterThan(0);

    const names = (
      await files()
        .find({}, { projection: { name: 1 } })
        .toArray()
    ).map((row) => row.name as string);
    expect(names.length).toBeGreaterThan(0);

    await ctx.app.get(DemoService).rebuild();

    const remaining = await documents().countDocuments({
      storedName: { $in: names },
    });
    expect(remaining).toBe(0);
    expect(await files().countDocuments({})).toBe(0);
  });
});
