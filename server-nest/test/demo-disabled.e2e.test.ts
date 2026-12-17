import { getModelToken } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DEMO_EMAIL_PATTERN } from '../src/demo/demo.constants.js';
import { DemoService } from '../src/demo/demo.service.js';
import { User } from '../src/users/schemas/user.schema.js';
import { createTestContext } from './utils/test-app.js';

describe('Demo mode (disabled)', () => {
  let ctx: Awaited<ReturnType<typeof createTestContext>>;

  const demoUsers = () =>
    ctx.app
      .get<Model<User>>(getModelToken(User.name))
      .countDocuments({ email: DEMO_EMAIL_PATTERN });

  beforeAll(async () => {
    ctx = await createTestContext({ demoMode: false });
  });

  afterAll(async () => {
    await ctx?.close();
  });

  it('reports that demo mode is off', async () => {
    const res = await request(ctx.server).get('/api/demo/status');

    expect(res.body).toEqual({ enabled: false });
  });

  it('refuses demo logins', async () => {
    const res = await request(ctx.server)
      .post('/api/demo/login')
      .send({ role: 'admin' });

    expect(res.status).toBe(404);
    expect(res.body.error).toBe('Demo mode is disabled');
  });

  it('refuses to seed or rebuild the company and writes no demo rows', async () => {
    const demo = ctx.app.get(DemoService);

    await expect(demo.ensureSeeded()).rejects.toThrow('Demo mode is disabled');
    await expect(demo.rebuild()).rejects.toThrow('Demo mode is disabled');
    expect(await demoUsers()).toBe(0);
  });
});
