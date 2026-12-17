import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Role } from '../src/common/enums/role.enum.js';
import { DemoService } from '../src/demo/demo.service.js';
import { leaveWindow } from './utils/factories.js';
import { createTestContext } from './utils/test-app.js';

const REAL_ADMIN = { email: 'admin@test.local', password: 'Admin#12345' };

interface NotificationPage {
  total: number;
  unreadCount: number;
}

describe('Notifications in demo mode', () => {
  let ctx: Awaited<ReturnType<typeof createTestContext>>;
  let realAdmin: Awaited<ReturnType<typeof ctx.login>>;
  let demoAdmin: ReturnType<typeof request.agent>;
  let demoEmployee: ReturnType<typeof request.agent>;

  const pageOf = async (agent: typeof demoAdmin) => {
    const res = await agent.get('/api/notifications');
    expect(res.status).toBe(200);
    return res.body as NotificationPage;
  };

  const signInAsDemo = async (role: 'admin' | 'employee') => {
    const agent = request.agent(ctx.server);
    const res = await agent.post('/api/demo/login').send({ role });
    expect(res.status).toBe(200);
    return agent;
  };

  beforeAll(async () => {
    ctx = await createTestContext({ demoMode: true });
    await ctx.createUser(REAL_ADMIN.email, REAL_ADMIN.password, Role.ADMIN);
    realAdmin = await ctx.login(REAL_ADMIN.email, REAL_ADMIN.password, 'admin');
    demoAdmin = await signInAsDemo('admin');
    demoEmployee = await signInAsDemo('employee');
  });

  afterAll(async () => {
    await ctx?.close();
  });

  it('seeds realistic notifications for the sample employee', async () => {
    expect(await pageOf(demoEmployee)).toMatchObject({
      total: 7,
      unreadCount: 5,
    });
    expect(await pageOf(demoAdmin)).toMatchObject({ total: 0, unreadCount: 0 });
    expect(await pageOf(realAdmin)).toMatchObject({ total: 0, unreadCount: 0 });
  });

  it('sends a demo request to the demo manager and never to an admin', async () => {
    const window = leaveWindow(40, 2);
    const res = await demoEmployee.post('/api/leave').send({
      type: 'ANNUAL',
      startDate: window.start,
      endDate: window.end,
      reason: 'Demo trip',
    });
    expect(res.status).toBe(201);
    expect(res.body.data.approvals[0].approverName).toBe('Khaled Mansour');

    expect(await pageOf(demoAdmin)).toMatchObject({ total: 0, unreadCount: 0 });
    expect(await pageOf(realAdmin)).toMatchObject({ total: 0, unreadCount: 0 });
    expect(await pageOf(demoEmployee)).toMatchObject({
      total: 7,
      unreadCount: 5,
    });
  });

  it('restores the seeded notifications when the company is rebuilt', async () => {
    await demoEmployee.post('/api/notifications/read-all');
    expect(await pageOf(demoEmployee)).toMatchObject({
      total: 7,
      unreadCount: 0,
    });

    await ctx.app.get(DemoService, { strict: false }).rebuild();

    const freshEmployee = await signInAsDemo('employee');

    expect(await pageOf(freshEmployee)).toMatchObject({
      total: 7,
      unreadCount: 5,
    });
    expect(await pageOf(realAdmin)).toMatchObject({ total: 0, unreadCount: 0 });
  });
});
