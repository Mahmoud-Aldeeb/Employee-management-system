import { getModelToken } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AuditLog } from '../src/audit/schemas/audit-log.schema.js';
import { createTestContext } from './utils/test-app.js';

const RETENTION_SECONDS = 180 * 24 * 60 * 60;

describe('Audit records in the demo', () => {
  let ctx: Awaited<ReturnType<typeof createTestContext>>;

  const logs = () =>
    ctx.app.get<Model<AuditLog>>(getModelToken(AuditLog.name)).collection;

  beforeAll(async () => {
    ctx = await createTestContext({ demoMode: true });
  });

  afterAll(async () => {
    await ctx?.close();
  });

  it('lets a record older than the window go', async () => {
    const expiry = (await logs().indexes()).find(
      (index) => index.expireAfterSeconds !== undefined,
    );

    expect(expiry?.key).toEqual({ createdAt: 1 });
    expect(expiry?.expireAfterSeconds).toBe(RETENTION_SECONDS);
  });
});
