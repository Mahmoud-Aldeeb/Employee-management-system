import { getModelToken } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AuditLog } from '../src/audit/schemas/audit-log.schema.js';
import { CompanySettings } from '../src/company-settings/schemas/company-settings.schema.js';
import { Holiday } from '../src/holidays/schemas/holiday.schema.js';
import { OneCompanyMigration } from '../src/maintenance/one-company.migration.js';
import { Workplace } from '../src/workplaces/schemas/workplace.schema.js';
import { createTestContext } from './utils/test-app.js';

describe('Leaving the two-company database behind', () => {
  let ctx: Awaited<ReturnType<typeof createTestContext>>;

  const model = <T>(token: string) =>
    ctx.app.get<Model<T>>(getModelToken(token), { strict: false });

  beforeAll(async () => {
    ctx = await createTestContext();
  });

  afterAll(async () => {
    await ctx?.close();
  });

  it('takes away the old demo company and keeps one settings record', async () => {
    const settings = model<CompanySettings>(CompanySettings.name);
    const workplaces = model<Workplace>(Workplace.name);
    const holidays = model<Holiday>(Holiday.name);
    const auditLogs = model<AuditLog>(AuditLog.name);

    await settings.deleteMany({});
    await settings.collection.insertMany([
      { companyName: 'The owner company', isDemo: false },
      { companyName: 'The demo company', isDemo: true },
    ]);
    await workplaces.collection.insertMany([
      { name: 'Owner office', latitude: 30, longitude: 31, isDemo: false },
      { name: 'Demo office', latitude: 30, longitude: 31, isDemo: true },
    ]);
    await holidays.collection.insertMany([
      {
        name: 'Owner day',
        date: new Date('2026-01-07T00:00:00.000Z'),
        isDemo: false,
      },
      {
        name: 'Demo day',
        date: new Date('2026-05-01T00:00:00.000Z'),
        isDemo: true,
      },
    ]);
    await auditLogs.collection.insertOne({
      action: 'ADMIN_LOGIN',
      actorId: new (await import('mongoose')).Types.ObjectId(),
      actorEmail: 'admin@demo.example.com',
      targetLabel: '',
      changes: [],
      isDemo: true,
      createdAt: new Date(),
    });

    await ctx.app.get(OneCompanyMigration).run();

    const keptSettings = await settings.find({}).lean().exec();
    expect(keptSettings).toHaveLength(1);
    expect(keptSettings[0].companyName).toBe('The owner company');
    expect((keptSettings[0] as { isDemo?: boolean }).isDemo).toBeUndefined();

    expect(
      (await workplaces.find({}).lean().exec()).map((row) => row.name),
    ).toEqual(['Owner office']);
    expect(
      (await holidays.find({}).lean().exec()).map((row) => row.name),
    ).toEqual(['Owner day']);
    expect(
      (await auditLogs.find({}).lean().exec()).map((row) => row.actorEmail),
    ).toEqual(['admin@demo.example.com']);
    expect(
      (await auditLogs.findOne({}).lean().exec()) as { isDemo?: boolean },
    ).not.toHaveProperty('isDemo');
  });

  it('changes nothing on a second run', async () => {
    const settings = model<CompanySettings>(CompanySettings.name);
    const before = await settings.countDocuments({});

    await ctx.app.get(OneCompanyMigration).run();

    expect(await settings.countDocuments({})).toBe(before);
  });
});
