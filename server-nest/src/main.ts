import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { serve } from 'inngest/express';
import { AppModule } from './app.module.js';
import { configureApp } from './app.setup.js';
import { InngestFunctionsService } from './inngest/inngest-functions.service.js';
import { InngestService } from './inngest/inngest.service.js';
import { OneCompanyMigration } from './maintenance/one-company.migration.js';
import { SalaryComponentsMigration } from './maintenance/salary-components.migration.js';

async function bootstrap() {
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

  // The one-company cleanup runs once the server is listening, in the
  // background: a slow or unhappy database can never keep the API from
  // answering, and a failure is logged and retried on the next start.
  void app.get(OneCompanyMigration).start();

  // The same rule for the salary components: a salary stored as three figures
  // is turned into named lines once the API is already answering, and a
  // failure is logged and tried again on the next start. Reading a legacy
  // salary never depends on it.
  void app.get(SalaryComponentsMigration).start();
}

bootstrap().catch((error: unknown) => {
  console.error('Failed to start the API', error);
  process.exit(1);
});
