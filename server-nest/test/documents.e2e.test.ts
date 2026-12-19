import { getConnectionToken } from '@nestjs/mongoose';
import type { Connection } from 'mongoose';
import { Types } from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Role } from '../src/common/enums/role.enum.js';
import { employeePayload } from './utils/factories.js';
import { createTestContext } from './utils/test-app.js';

const ADMIN = { email: 'admin.docs@test.local', password: 'Admin#12345' };
const OWNER = employeePayload('owner.docs@test.local', {
  firstName: 'Owner',
  lastName: 'Docs',
});
const OTHER = employeePayload('other.docs@test.local', {
  firstName: 'Other',
  lastName: 'Docs',
});

const PDF_BYTES = Buffer.from(
  '%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n',
);
const PNG_BYTES = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49,
  0x48, 0x44, 0x52,
]);

interface DocumentView {
  id: string;
  uploadedByMe?: boolean;
  employeeId: string;
  type: string;
  title: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  downloadUrl: string;
}

describe('Employee documents', () => {
  let ctx: Awaited<ReturnType<typeof createTestContext>>;
  let admin: Awaited<ReturnType<typeof ctx.login>>;
  let owner: Awaited<ReturnType<typeof ctx.login>>;
  let other: Awaited<ReturnType<typeof ctx.login>>;
  let ownerId: string;
  let otherId: string;
  let contract: DocumentView;
  let certificate: DocumentView;

  const documents = () =>
    (ctx.app.get(getConnectionToken()) as Connection).collection(
      'employeedocuments',
    );

  const files = () =>
    (ctx.app.get(getConnectionToken()) as Connection).collection(
      'document_files',
    );

  const create = async (payload: ReturnType<typeof employeePayload>) => {
    const res = await admin.post('/api/employees').send(payload);
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    return res.body.employee._id as string;
  };

  const upload = (
    employeeId: string,
    body: { type?: string; title?: string },
    file: { name: string; mime: string; bytes: Buffer },
  ) =>
    admin
      .post(`/api/employees/${employeeId}/documents`)
      .field('type', body.type ?? 'CONTRACT')
      .field('title', body.title ?? '')
      .attach('file', file.bytes, {
        filename: file.name,
        contentType: file.mime,
      });

  beforeAll(async () => {
    ctx = await createTestContext();
    await ctx.createUser(ADMIN.email, ADMIN.password, Role.ADMIN);
    admin = await ctx.login(ADMIN.email, ADMIN.password, 'admin');

    ownerId = await create(OWNER);
    otherId = await create(OTHER);

    owner = await ctx.login(OWNER.email, OWNER.password, 'employee');
    other = await ctx.login(OTHER.email, OTHER.password, 'employee');
  });

  afterAll(async () => {
    await ctx?.close();
  });

  it('stores a PDF against the employee record', async () => {
    const res = await upload(
      ownerId,
      { type: 'CONTRACT', title: '2026 contract' },
      { name: 'contract.pdf', mime: 'application/pdf', bytes: PDF_BYTES },
    );

    expect(res.status, JSON.stringify(res.body)).toBe(201);
    contract = res.body.data as DocumentView;
    expect(contract).toMatchObject({
      employeeId: ownerId,
      type: 'CONTRACT',
      title: '2026 contract',
      name: 'contract.pdf',
      mimeType: 'application/pdf',
      sizeBytes: PDF_BYTES.length,
    });
    expect(contract.downloadUrl).toBe(
      `/employees/${ownerId}/documents/${contract.id}/file`,
    );
  });

  it('keeps the bytes under a name of its own, away from the record rows', async () => {
    const rows = await files()
      .find({}, { projection: { data: 0 } })
      .toArray();

    expect(rows).toHaveLength(1);
    expect(rows[0].name).toMatch(/^[a-f0-9]{32}\.pdf$/);
  });

  it('accepts a PNG and ignores any path in the uploaded name', async () => {
    const res = await upload(
      ownerId,
      { type: 'CERTIFICATE', title: 'Safety course' },
      {
        name: '../../etc/passwd.png',
        mime: 'image/png',
        bytes: PNG_BYTES,
      },
    );

    expect(res.status, JSON.stringify(res.body)).toBe(201);
    certificate = res.body.data as DocumentView;
    expect(certificate.name).toBe('passwd.png');
    expect(await files().countDocuments({})).toBe(2);
  });

  it('lists the documents of one employee for an admin', async () => {
    const res = await admin.get(`/api/employees/${ownerId}/documents`);

    expect(res.status).toBe(200);
    expect((res.body.data as DocumentView[]).map((row) => row.name)).toEqual([
      'passwd.png',
      'contract.pdf',
    ]);
  });

  it('refuses a file whose bytes are not what it claims to be', async () => {
    const res = await upload(
      ownerId,
      {},
      {
        name: 'fake.pdf',
        mime: 'application/pdf',
        bytes: Buffer.from('this is not a pdf at all'),
      },
    );

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Only PDF, JPG and PNG files can be uploaded');
  });

  it('refuses a type nobody asked for', async () => {
    const res = await upload(
      ownerId,
      {},
      {
        name: 'notes.txt',
        mime: 'text/plain',
        bytes: Buffer.from('plain text'),
      },
    );

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Only PDF, JPG and PNG files can be uploaded');
  });

  it('refuses a file over the size limit', async () => {
    const res = await upload(
      ownerId,
      {},
      {
        name: 'huge.pdf',
        mime: 'application/pdf',
        bytes: Buffer.concat([PDF_BYTES, Buffer.alloc(10 * 1024 * 1024)]),
      },
    );

    expect(res.status).toBe(413);
  });

  it('downloads a document as an attachment, never inline', async () => {
    const res = await admin.get(
      `/api/employees/${ownerId}/documents/${contract.id}/file`,
    );

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('application/pdf');
    expect(res.headers['content-disposition']).toBe(
      'attachment; filename="contract.pdf"; filename*=UTF-8\'\'contract.pdf',
    );
    expect(res.headers['cache-control']).toBe('private, no-store');
    expect(Buffer.from(res.body).equals(PDF_BYTES)).toBe(true);
  });

  it('lets the employee see and download their own documents', async () => {
    const list = await owner.get('/api/documents/mine');

    expect(list.status).toBe(200);
    expect((list.body.data as DocumentView[]).map((row) => row.name)).toEqual([
      'passwd.png',
      'contract.pdf',
    ]);
    expect((list.body.data as DocumentView[])[0].downloadUrl).toBe(
      `/documents/mine/${certificate.id}/file`,
    );

    const file = await owner.get(`/api/documents/mine/${contract.id}/file`);

    expect(file.status).toBe(200);
    expect(Buffer.from(file.body).equals(PDF_BYTES)).toBe(true);
  });

  it('keeps one employee out of another employee record', async () => {
    const list = await other.get(`/api/employees/${ownerId}/documents`);
    expect(list.status).toBe(403);

    const mine = await other.get('/api/documents/mine');
    expect(mine.body.data).toEqual([]);

    const file = await other.get(`/api/documents/mine/${contract.id}/file`);
    expect(file.status).toBe(404);

    const stolen = await other.get(
      `/api/employees/${ownerId}/documents/${contract.id}/file`,
    );
    expect(stolen.status).toBe(403);
  });

  it('keeps an employee out of the admin document routes', async () => {
    const uploadAttempt = await owner
      .post(`/api/employees/${ownerId}/documents`)
      .field('type', 'OTHER')
      .attach('file', PDF_BYTES, {
        filename: 'mine.pdf',
        contentType: 'application/pdf',
      });
    expect(uploadAttempt.status).toBe(403);

    const deleteAttempt = await owner.delete(
      `/api/employees/${ownerId}/documents/${contract.id}`,
    );
    expect(deleteAttempt.status).toBe(403);
  });

  it('never serves a document without a signed-in account', async () => {
    const anonymous = request(ctx.app.getHttpServer());

    const file = await anonymous.get(
      `/api/employees/${ownerId}/documents/${contract.id}/file`,
    );
    expect(file.status).toBe(401);

    const list = await anonymous.get(`/api/employees/${ownerId}/documents`);
    expect(list.status).toBe(401);
  });

  it('deletes the record and the file', async () => {
    const res = await admin.delete(
      `/api/employees/${ownerId}/documents/${certificate.id}`,
    );

    expect(res.status).toBe(200);
    expect(await files().countDocuments({})).toBe(1);

    const gone = await admin.get(
      `/api/employees/${ownerId}/documents/${certificate.id}/file`,
    );
    expect(gone.status).toBe(404);

    const list = await admin.get(`/api/employees/${ownerId}/documents`);
    expect((list.body.data as DocumentView[]).map((row) => row.name)).toEqual([
      'contract.pdf',
    ]);
  });

  it('answers 404 for a document that belongs to another employee record', async () => {
    const res = await admin.get(
      `/api/employees/${otherId}/documents/${contract.id}/file`,
    );

    expect(res.status).toBe(404);
  });

  it('records the upload and the deletion in the audit log', async () => {
    const res = await admin.get('/api/audit-logs?limit=50');
    const actions = (res.body.data as { action: string }[]).map(
      (row) => row.action,
    );

    expect(actions).toContain('DOCUMENT_UPLOADED');
    expect(actions).toContain('DOCUMENT_DELETED');
  });

  it('lets an employee attach a file to their own record', async () => {
    const res = await owner
      .post('/api/documents/mine')
      .field('type', 'CERTIFICATE')
      .field('title', 'My certificate')
      .attach('file', PNG_BYTES, {
        filename: 'mine.png',
        contentType: 'image/png',
      });

    expect(res.status, JSON.stringify(res.body)).toBe(201);
    expect(res.body.data).toMatchObject({
      type: 'CERTIFICATE',
      name: 'mine.png',
      uploadedByMe: true,
    });

    const list = await owner.get('/api/documents/mine');
    const rows = list.body.data as DocumentView[];
    expect(rows.map((row) => row.name)).toContain('mine.png');
    expect(rows.find((row) => row.name === 'mine.png')?.uploadedByMe).toBe(
      true,
    );
    expect(rows.find((row) => row.name === 'contract.pdf')?.uploadedByMe).toBe(
      false,
    );

    const file = await owner.get(
      `/api/documents/mine/${res.body.data.id}/file`,
    );
    expect(file.status).toBe(200);
  });

  it('shows the admin the file the employee attached', async () => {
    const list = await admin.get(`/api/employees/${ownerId}/documents`);

    expect(list.status).toBe(200);
    expect((list.body.data as DocumentView[]).map((row) => row.name)).toContain(
      'mine.png',
    );
  });

  it('refuses an employee file that is not what it claims to be', async () => {
    const res = await owner
      .post('/api/documents/mine')
      .field('type', 'OTHER')
      .attach('file', Buffer.from('not a pdf at all'), {
        filename: 'fake.pdf',
        contentType: 'application/pdf',
      });

    expect(res.status).toBe(400);
  });

  it('lets an employee delete only what they uploaded', async () => {
    const adminFile = await owner.delete(`/api/documents/mine/${contract.id}`);
    expect(adminFile.status).toBe(403);

    const list = await owner.get('/api/documents/mine');
    const mine = (list.body.data as DocumentView[]).find(
      (row) => row.name === 'mine.png',
    )!;

    const removed = await owner.delete(`/api/documents/mine/${mine.id}`);
    expect(removed.status).toBe(200);

    const after = await owner.get('/api/documents/mine');
    expect(
      (after.body.data as DocumentView[]).map((row) => row.name),
    ).not.toContain('mine.png');
  });

  it('answers 404 when the stored file is gone', async () => {
    const record = (await documents().findOne({
      _id: new Types.ObjectId(contract.id),
    })) as { storedName: string } | null;
    await files().deleteOne({ name: record!.storedName });

    const res = await admin.get(
      `/api/employees/${ownerId}/documents/${contract.id}/file`,
    );

    expect(res.status).toBe(404);
    expect(res.body.error).toBe('The file for this document is gone');
  });
});
