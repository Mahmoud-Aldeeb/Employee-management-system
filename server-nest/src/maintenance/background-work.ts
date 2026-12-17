import { Logger, type INestApplication, type Type } from '@nestjs/common';
import { OneCompanyMigration } from './one-company.migration.js';
import { SalaryComponentsMigration } from './salary-components.migration.js';

const logger = new Logger('Bootstrap');

/** A job that does its work in the background, after the server is listening. */
export interface BackgroundWork {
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

function describe(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}
