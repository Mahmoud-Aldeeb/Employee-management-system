import { Logger, type INestApplication, type Type } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { serve } from 'inngest/express';
import { pathToFileURL } from 'node:url';
import { configureApp } from './app.setup.js';
import { InngestFunctionsService } from './inngest/inngest-functions.service.js';
import { InngestService } from './inngest/inngest.service.js';
import { OneCompanyMigration } from './maintenance/one-company.migration.js';
import { SalaryComponentsMigration } from './maintenance/salary-components.migration.js';

const logger = new Logger('Bootstrap');

/** A job that does its work in the background, after the server is listening. */
interface BackgroundWork {
  start(): Promise<unknown> | unknown;
}

/**
 * Everything that runs in the background once the API answers. A migration is
 * safe to call again: the second start is a no-op because the note it wrote the
 * first time is still there.
 */
export const BACKGROUND_WORK: Type<BackgroundWork>[] = [
  OneCompanyMigration,
  SalaryComponentsMigration,
];

/**
 * Starts the background work on a server that is already listening.
 *
 * Nothing here may reach the caller. A job that cannot be built, throws on the
 * way, or fails later is logged and tried again on the next start, and one
 * unhappy job never keeps the next one from starting. A promise left without a
 * handler would end the process on Node 24, which is the whole API down for
 * work nobody is waiting for.
 */
export function startBackgroundWork(
  app: INestApplication,
  jobs: Type<BackgroundWork>[] = BACKGROUND_WORK,
) {
  for (const job of jobs) {
    try {
      const work = app.get(job);
      void Promise.resolve(work.start()).catch((error: unknown) => {
        logger.error(
          `${job.name} stopped and will run again on the next start: ${describe(error)}`,
        );
      });
    } catch (error) {
      logger.error(
        `${job.name} could not be started and will run again on the next start: ${describe(error)}`,
      );
    }
  }
}

export async function bootstrap() {
  // Imported here rather than at the top: the module graph reads and checks the
  // environment as it is built, and importing this file must not need one. That
  // is what lets a test import the boot path and hold it to what it promises.
  const { AppModule } = await import('./app.module.js');
  const app = await NestFactory.create(AppModule, { bodyParser: false });
  const config = app.get(ConfigService);

  configureApp(app);

  const inngest = app.get(InngestService);
  const inngestFunctions = app.get(InngestFunctionsService);
  app.use(
    '/api/inngest',
    serve({
      client: inngest.client,
      functions: inngestFunctions.getFunctions(),
    }),
  );

  await app.listen(config.getOrThrow<number>('PORT'));

  // The cleanup and the salary components run once the server is listening, in
  // the background: a slow or unhappy database can never keep the API from
  // answering, and a failure is logged and retried on the next start.
  startBackgroundWork(app);
}

/** True when this file is the process entry point, and not an import. */
function isEntryPoint() {
  const entry = process.argv[1];
  return entry !== undefined && import.meta.url === pathToFileURL(entry).href;
}

if (isEntryPoint()) {
  void bootstrap().catch((error: unknown) => {
    console.error('Failed to start the API', error);
    process.exit(1);
  });
}

function describe(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}
