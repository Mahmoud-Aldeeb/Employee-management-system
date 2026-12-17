import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { serve } from 'inngest/express';
import { AppModule } from './app.module.js';
import { configureApp } from './app.setup.js';
import { InngestFunctionsService } from './inngest/inngest-functions.service.js';
import { InngestService } from './inngest/inngest.service.js';
import { startBackgroundWork } from './maintenance/background-work.js';

export async function bootstrap() {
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

// The API starts by loading this file, and nothing else may decide that.
// Vercel builds the Nest app as one Vercel Function that imports this module;
// it never runs `node dist/main.js`, so a start guarded on process.argv[1] left
// the function with no server at all and every request answered 500.
void bootstrap().catch((error: unknown) => {
  console.error('Failed to start the API', error);
  process.exit(1);
});
