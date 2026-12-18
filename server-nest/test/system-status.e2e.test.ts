import { getConnectionToken } from '@nestjs/mongoose';
import type { Connection } from 'mongoose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AdminPermission } from '../src/common/enums/admin-permission.enum.js';
import { Role } from '../src/common/enums/role.enum.js';
import { employeePayload } from './utils/factories.js';
import { createTestContext } from './utils/test-app.js';

const OWNER = { email: 'owner@test.local', password: 'Owner#12345' };
const HELPER = { email: 'helper@test.local', password: 'Helper#12345' };
const STAFF = { email: 'staff@test.local', password: 'Staff#12345' };

interface Row {
  key: string;
  level: string;
  code: string;
  values: Record<string, string | number>;
  ranAt: string | null;
}

interface Report {
  email: Row;
  jobs: Row[];
  database: Row;
  storage: Row;
  app: {
    version: string;
    commit: string;
    environment: string;
    demoMode: boolean;
    uptimeSeconds: number;
  };
  checkedAt: string;
}

describe('System status', () => {
  let ctx: Awaited<ReturnType<typeof createTestContext>>;
  let owner: Awaited<ReturnType<typeof ctx.login>>;

  const beats = () =>
    (ctx.app.get(getConnectionToken()) as Connection).collection(
      'systemheartbeats',
    );

  beforeAll(async () => {
    ctx = await createTestContext();
    await ctx.createUser(OWNER.email, OWNER.password, Role.ADMIN, {
      isOwnerAdmin: true,
    });
    await ctx.createUser(HELPER.email, HELPER.password, Role.ADMIN, {
      isOwnerAdmin: false,
      permissions: [AdminPermission.VIEW_SALARIES],
    });
    await ctx.createUser(STAFF.email, STAFF.password, Role.EMPLOYEE);
    owner = await ctx.login(OWNER.email, OWNER.password, 'admin');
  });

  afterAll(async () => {
    await ctx?.close();
  });

  it('answers the owner with every check', async () => {
    const res = await owner.get('/api/system-status');

    expect(res.status).toBe(200);
    const report = res.body as Report;
    expect(report.database.level).toBe('ok');
    expect(report.storage.level).toBe('ok');
    expect(report.database.code).toBe('up');
    expect(typeof report.database.values.ms).toBe('number');
    expect(report.jobs.map((job) => job.key)).toEqual([
      'absence-marking-cron',
      'attendance-reminder-cron',
      'demo-reset',
    ]);
    expect(report.app.version).not.toBe('');
    expect(report.app.environment).not.toBe('');
  });

  it('carries no secret, only what the owner may read', async () => {
    const res = await owner.get('/api/system-status');
    const keys: string[] = [];
    const walk = (value: unknown) => {
      if (Array.isArray(value)) return value.forEach(walk);
      if (value && typeof value === 'object') {
        for (const [key, inner] of Object.entries(value)) {
          keys.push(key);
          walk(inner);
        }
      }
    };
    walk(res.body);

    // The names of the settings that are missing may show; their values never do.
    expect(keys.filter((key) => /pass|secret|token|uri/i.test(key))).toEqual([]);
    expect(JSON.stringify(res.body)).not.toMatch(/mongodb(\+srv)?:\/\//i);
  });

  it('says a job has never run until it has', async () => {
    const before = (await owner.get('/api/system-status')).body as Report;
    const absence = before.jobs.find(
      (job) => job.key === 'absence-marking-cron',
    );
    expect(absence?.level).toBe('unknown');
    expect(absence?.ranAt).toBeNull();
  });

  it('shows the job that last ran and how long ago', async () => {
    await beats().insertOne({
      key: 'absence-marking-cron',
      ranAt: new Date(Date.now() - 3 * 3_600_000),
      outcome: 'ok',
      detail: 'Marked 2026-12-17',
    });

    const report = (await owner.get('/api/system-status')).body as Report;
    const absence = report.jobs.find(
      (job) => job.key === 'absence-marking-cron',
    );

    expect(absence?.level).toBe('ok');
    expect(absence?.code).toBe('ok');
    expect(absence?.values.hours).toBe(3);
    expect(absence?.ranAt).not.toBeNull();
  });

  it('calls a job that failed last time a problem', async () => {
    await beats().insertOne({
      key: 'attendance-reminder-cron',
      ranAt: new Date(),
      outcome: 'failed',
      detail: 'Inngest refused the event',
    });

    const report = (await owner.get('/api/system-status')).body as Report;
    const reminder = report.jobs.find(
      (job) => job.key === 'attendance-reminder-cron',
    );

    expect(reminder?.level).toBe('problem');
    expect(reminder?.code).toBe('failed');
    expect(reminder?.values.error).toBe('Inngest refused the event');
  });

  it('tells the owner when email is not configured instead of pretending', async () => {
    const report = (await owner.get('/api/system-status')).body as Report;
    const res = await owner.post('/api/system-status/test-email');

    expect(report.email.level).toBe('problem');
    expect(report.email.code).toBe('unconfigured');
    expect(String(report.email.values.missing)).toMatch(/SMTP_|SENDER_EMAIL/);
    expect(res.status).toBe(201);
    expect(res.body.sent).toBe(false);
    expect(res.body.error).toMatch(/Email is not configured/);
  });

  it('keeps the panel to the owner', async () => {
    const helper = await ctx.login(HELPER.email, HELPER.password, 'admin');
    const staff = await ctx.login(STAFF.email, STAFF.password, 'employee');

    expect((await helper.get('/api/system-status')).status).toBe(403);
    expect((await staff.get('/api/system-status')).status).toBe(403);
    expect((await helper.post('/api/system-status/test-email')).status).toBe(403);
  });

  it('is closed to a request with no session', async () => {
    const { default: request } = await import('supertest');
    const res = await request(ctx.server).get('/api/system-status');
    expect(res.status).toBe(401);
  });
});
