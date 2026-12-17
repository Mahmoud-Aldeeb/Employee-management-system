import { getModelToken } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AuditLog } from '../src/audit/schemas/audit-log.schema.js';
import { Role } from '../src/common/enums/role.enum.js';
import {
  DEMO_ADMIN_EMAIL,
  DEMO_EMAIL_PATTERN,
} from '../src/demo/demo.constants.js';
import { DemoService } from '../src/demo/demo.service.js';
import { createTestContext } from './utils/test-app.js';

const ADMIN = { email: 'admin@test.local', password: 'Admin#12345' };

interface AuditPage {
  total: number;
  data: { actorEmail: string }[];
}

describe('Audit log with the demo data', () => {
  let ctx: Awaited<ReturnType<typeof createTestContext>>;
  let auditModel: Model<AuditLog>;

  const demoLogin = async () => {
    const agent = request.agent(ctx.server);
    const login = await agent.post('/api/demo/login').send({ role: 'admin' });
    expect(login.status).toBe(200);
    return agent;
  };

  beforeAll(async () => {
    ctx = await createTestContext({ demoMode: true });
    await ctx.createUser(ADMIN.email, ADMIN.password, Role.ADMIN);
    auditModel = ctx.app.get<Model<AuditLog>>(getModelToken(AuditLog.name), {
      strict: false,
    });
  });

  afterAll(async () => {
    await ctx?.close();
  });

  it('shows the whole history of the company to the owner and to a visitor', async () => {
    const demo = await demoLogin();
    const owner = await ctx.login(ADMIN.email, ADMIN.password, 'admin');

    const demoPage = (await demo.get('/api/audit-logs?limit=50'))
      .body as AuditPage;
    const ownerPage = (await owner.get('/api/audit-logs?limit=50'))
      .body as AuditPage;

    expect(demoPage.total).toBeGreaterThan(20);
    expect(ownerPage.total).toBe(demoPage.total);
    expect(ownerPage.data.some((row) => row.actorEmail === ADMIN.email)).toBe(
      true,
    );
    expect(
      ownerPage.data.some((row) =>
        row.actorEmail.endsWith('@demo.example.com'),
      ),
    ).toBe(true);
  });

  it('drops what the demo accounts did and keeps the owner activity on a rebuild', async () => {
    const demo = await demoLogin();
    const owner = await ctx.login(ADMIN.email, ADMIN.password, 'admin');
    expect(
      await auditModel.countDocuments({
        actorEmail: DEMO_EMAIL_PATTERN,
        action: 'ADMIN_LOGIN',
      }),
    ).toBeGreaterThan(0);

    await ctx.app.get(DemoService, { strict: false }).rebuild();

    expect(
      await auditModel.countDocuments({
        actorEmail: DEMO_EMAIL_PATTERN,
        action: 'ADMIN_LOGIN',
      }),
    ).toBe(0);
    expect(await auditModel.countDocuments({})).toBeGreaterThan(20);
    expect(
      await auditModel.countDocuments({ actorEmail: ADMIN.email }),
    ).toBeGreaterThan(0);
    expect(
      await auditModel.countDocuments({ actorEmail: DEMO_ADMIN_EMAIL }),
    ).toBeGreaterThan(20);

    const page = (await owner.get('/api/audit-logs?limit=50'))
      .body as AuditPage;
    expect(page.data.some((row) => row.actorEmail === ADMIN.email)).toBe(true);

    // A visitor whose account was recreated signs in again and reads the same
    // history.
    expect((await demo.get('/api/audit-logs?limit=50')).status).toBe(401);
    const fresh = await demoLogin();
    expect((await fresh.get('/api/audit-logs?limit=50')).status).toBe(200);
  });
});
