import { Controller, Get, type INestApplication } from '@nestjs/common';
import { getConnectionToken, getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import type { Connection, Model } from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CompanySettings } from '../src/company-settings/schemas/company-settings.schema.js';
import { startBackgroundWork } from '../src/maintenance/background-work.js';
import { OneCompanyMigration } from '../src/maintenance/one-company.migration.js';
import { SalaryComponentsMigration } from '../src/maintenance/salary-components.migration.js';
import { createTestContext } from './utils/test-app.js';

/** The note a migration writes so its work runs once per database. */
const MARKER = 'one-company-v1';

@Controller('ping')
class PingController {
  @Get()
  ping() {
    return { ok: true };
  }
}

/** A job that is asked for and was never provided, as a broken wiring would be. */
class MissingJob {
  start() {
    return Promise.resolve();
  }
}

describe('The boot path', () => {
  describe('when a background job throws', () => {
    let app: INestApplication;
    const started: string[] = [];

    beforeAll(async () => {
      const moduleRef = await Test.createTestingModule({
        controllers: [PingController],
        providers: [
          {
            provide: OneCompanyMigration,
            useValue: {
              // Thrown on the way in, not returned as a rejected promise.
              start: () => {
                started.push('one-company');
                throw new Error('the cleanup could not read the database');
              },
            },
          },
          {
            provide: SalaryComponentsMigration,
            useValue: {
              start: async () => {
                started.push('salary-components');
                throw new Error('the migration could not read the database');
              },
            },
          },
        ],
      }).compile();

      app = moduleRef.createNestApplication();
      await app.listen(0);
    });

    afterAll(async () => {
      await app?.close();
    });

    it('leaves the API answering, and the job after it still starts', async () => {
      const unhandled: unknown[] = [];
      const collect = (reason: unknown) => unhandled.push(reason);
      process.on('unhandledRejection', collect);

      try {
        expect(() =>
          startBackgroundWork(app, [
            OneCompanyMigration,
            MissingJob,
            SalaryComponentsMigration,
          ]),
        ).not.toThrow();

        // A rejection is only reported on a later turn of the event loop.
        await new Promise((resolve) => setTimeout(resolve, 50));

        expect(unhandled).toEqual([]);
        expect(started).toEqual(['one-company', 'salary-components']);

        const res = await request(app.getHttpServer()).get('/ping');
        expect(res.status).toBe(200);
        expect(res.body).toEqual({ ok: true });
      } finally {
        process.off('unhandledRejection', collect);
      }
    });
  });

  describe('on a second start', () => {
    let ctx: Awaited<ReturnType<typeof createTestContext>>;

    beforeAll(async () => {
      ctx = await createTestContext();
    });

    afterAll(async () => {
      await ctx?.close();
    });

    it('skips the cleanup because the first start left its note', async () => {
      const settings = ctx.app.get<Model<CompanySettings>>(
        getModelToken(CompanySettings.name),
        { strict: false },
      );
      const notes = ctx.app
        .get<Connection>(getConnectionToken())
        .collection<{ _id: string; at?: Date }>('migrations');
      const migration = ctx.app.get(OneCompanyMigration);

      const before = await settings.countDocuments({});
      await settings.collection.insertOne({
        companyName: 'The demo company',
        isDemo: true,
      });

      await migration.start();

      expect(await notes.findOne({ _id: MARKER })).not.toBeNull();
      expect(await settings.countDocuments({})).toBe(before);

      // A row that turns up after the cleanup finished stays: the second start
      // reads the note and does nothing at all.
      await settings.collection.insertOne({
        companyName: 'The demo company',
        isDemo: true,
      });

      await migration.start();

      expect(await settings.collection.countDocuments({ isDemo: true })).toBe(1);
      expect(await notes.countDocuments({ _id: MARKER })).toBe(1);
    });
  });
});
