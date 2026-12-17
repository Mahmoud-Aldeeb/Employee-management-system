import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Role } from '../src/common/enums/role.enum.js';
import { DemoService } from '../src/demo/demo.service.js';
import { createTestContext } from './utils/test-app.js';
import { employeePayload } from './utils/factories.js';

const OWNER = { email: 'admin@test.local', password: 'Admin#12345' };

interface WorkplaceRow {
  name: string;
}

describe('Work locations with the demo data', () => {
  let ctx: Awaited<ReturnType<typeof createTestContext>>;
  let owner: Awaited<ReturnType<typeof ctx.login>>;
  let demoAdmin: ReturnType<typeof request.agent>;
  let demoEmployee: ReturnType<typeof request.agent>;

  const signInAsDemo = async (role: 'admin' | 'employee') => {
    const agent = request.agent(ctx.server);
    expect((await agent.post('/api/demo/login').send({ role })).status).toBe(
      200,
    );
    return agent;
  };

  const namesFor = async (agent: typeof demoAdmin) =>
    ((await agent.get('/api/workplaces')).body as WorkplaceRow[]).map(
      (row) => row.name,
    );

  beforeAll(async () => {
    ctx = await createTestContext({ demoMode: true });
    await ctx.createUser(OWNER.email, OWNER.password, Role.ADMIN);
    owner = await ctx.login(OWNER.email, OWNER.password, 'admin');
    demoAdmin = await signInAsDemo('admin');
    demoEmployee = await signInAsDemo('employee');
  });

  afterAll(async () => {
    await ctx?.close();
  });

  it('shows the owner and a visitor the same one location', async () => {
    expect(await namesFor(demoAdmin)).toEqual(['Cairo HQ']);
    expect(await namesFor(owner as unknown as typeof demoAdmin)).toEqual([
      'Cairo HQ',
    ]);
  });

  it('does not restrict the sample employees', async () => {
    const policy = await demoEmployee.get('/api/attendance/policy');
    expect(policy.body.locationRequired).toBe(false);

    const res = await demoEmployee.post('/api/attendance').send({
      direction: 'CHECK_IN',
    });

    expect(res.status).toBe(200);
    expect(res.body.data.checkInLocation).toBeNull();
    expect(res.body.data.locationFlag).toBeNull();
  });

  it('still restricts an employee who is not one of the sample accounts', async () => {
    const payload = employeePayload('real.staff@test.local');
    expect((await owner.post('/api/employees').send(payload)).status).toBe(201);
    const staff = await ctx.login(payload.email, payload.password, 'employee');

    expect((await staff.get('/api/attendance/policy')).body).toEqual({
      locationRequired: true,
      workplaces: [{ name: 'Cairo HQ', radiusMeters: 150 }],
    });
    expect(
      (await staff.post('/api/attendance').send({ direction: 'CHECK_IN' }))
        .status,
    ).toBe(422);
    expect(
      (await demoEmployee.get('/api/attendance/policy')).body.locationRequired,
    ).toBe(false);
  });

  it('clears the locations a visitor added when the company is rebuilt', async () => {
    await demoAdmin
      .post('/api/workplaces')
      .send({ name: 'Visitor Office', latitude: 30.1, longitude: 31.3 });
    expect(await namesFor(demoAdmin)).toEqual(['Cairo HQ', 'Visitor Office']);

    await ctx.app.get(DemoService, { strict: false }).rebuild();

    expect(await namesFor(await signInAsDemo('admin'))).toEqual(['Cairo HQ']);
  });
});
