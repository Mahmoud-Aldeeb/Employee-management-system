import { getModelToken } from '@nestjs/mongoose';
import { Types, type Model } from 'mongoose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AuditRetention } from '../src/audit/audit-retention.js';
import { AuditLog } from '../src/audit/schemas/audit-log.schema.js';
import { createTestContext } from './utils/test-app.js';

const RETENTION_SECONDS = 180 * 24 * 60 * 60;
const OWNER = 'owner@test.local';

const olderThanTheWindow = () => ({
  action: 'EMPLOYEE_UPDATED',
  actorId: new Types.ObjectId(),
  actorEmail: OWNER,
  targetLabel: 'A record from last year',
  changes: [],
  createdAt: new Date(Date.now() - 200 * 24 * 60 * 60 * 1000),
});

describe('Audit records in a company install', () => {
  let ctx: Awaited<ReturnType<typeof createTestContext>>;

  const logs = () =>
    ctx.app.get<Model<AuditLog>>(getModelToken(AuditLog.name)).collection;

  const expiring = async () =>
    (await logs().indexes()).filter(
      (index) => index.expireAfterSeconds !== undefined,
    );

  beforeAll(async () => {
    ctx = await createTestContext();
  });

  afterAll(async () => {
    await ctx?.close();
  });

  it('keeps a record older than the retention window', async () => {
    await logs().insertOne(olderThanTheWindow());

    expect(await expiring()).toEqual([]);
    expect(await logs().countDocuments({ actorEmail: OWNER })).toBe(1);
  });

  it('drops the expiry an older install left behind', async () => {
    await logs().createIndex(
      { createdAt: 1 },
      { expireAfterSeconds: RETENTION_SECONDS },
    );

    await ctx.app.get(AuditRetention).onApplicationBootstrap();

    expect(await expiring()).toEqual([]);
    expect(await logs().countDocuments({ actorEmail: OWNER })).toBe(1);
  });
});
