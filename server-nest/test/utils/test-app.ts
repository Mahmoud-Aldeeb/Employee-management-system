import type { INestApplication } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import bcrypt from 'bcrypt';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import type { Connection } from 'mongoose';
import request from 'supertest';
import { configureApp } from '../../src/app.setup.js';
import type { AdminPermission } from '../../src/common/enums/admin-permission.enum.js';
import { Role } from '../../src/common/enums/role.enum.js';
import { InngestService } from '../../src/inngest/inngest.service.js';
import { UsersService } from '../../src/users/users.service.js';
import { MailService } from '../../src/mail/mail.service.js';

export interface InngestEvent {
  name: string;
  data: Record<string, unknown>;
}

/** The steps a test runs at once instead of waiting for Inngest to resume it. */
export interface TestStep {
  run<T>(id: string, fn: () => Promise<T>): Promise<T>;
  sleep(id: string, duration: string): Promise<void>;
}

export interface TestFunction {
  id: string;
  handler: (input: {
    event: { data: Record<string, unknown> };
    step: TestStep;
  }) => Promise<unknown>;
}

export interface SentMail {
  to: string;
  subject: string;
  html: string;
  kind: 'account' | 'reminder';
}

export interface TestContextOptions {
  demoMode?: boolean;
}

/**
 * Starts the in-memory database the suite runs against.
 *
 * A launch can fail for reasons that have nothing to do with the code under
 * test: every file starts its own copy, several start at the same moment, and
 * two can pick the same free port, or a loaded runner can miss the launch
 * timeout. One retry with fresh ports turns that into a second's delay instead
 * of a red build.
 */
async function startDatabase() {
  let lastError: unknown;

  for (let attempt = 1; attempt <= 2; attempt += 1) {
    try {
      return await MongoMemoryReplSet.create({
        replSet: { count: 1, storageEngine: 'wiredTiger' },
        instanceOpts: [{ launchTimeout: 120_000 }],
      });
    } catch (error) {
      lastError = error;
      if (attempt < 2) {
        await new Promise((resolve) => setTimeout(resolve, 1_000));
      }
    }
  }

  throw lastError;
}

export async function createTestContext(options: TestContextOptions = {}) {
  const mongod = await startDatabase();

  try {
    return await buildContext(mongod, options);
  } catch (error) {
    // A setup that stops halfway must not leave a database running behind it:
    // the next file in this process would find the port and the memory taken.
    await mongod.stop().catch(() => undefined);
    throw error;
  }
}

async function buildContext(
  mongod: MongoMemoryReplSet,
  options: TestContextOptions,
) {
  process.env.NODE_ENV = 'test';
  process.env.MONGODB_URL = mongod.getUri('ems-test');
  process.env.JWT_SECRET = 'test-access-secret-0123456789-abcdefghij';
  process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-0123456789-abcdefghij';
  process.env.CLIENT_URL = 'http://localhost:5173';
  process.env.DEMO_MODE = String(options.demoMode ?? false);

  const { AppModule } = await import('../../src/app.module.js');

  const events: InngestEvent[] = [];
  const functions: TestFunction[] = [];
  const fakeInngest = {
    client: {
      createFunction: (
        opts: { id: string },
        handler: TestFunction['handler'],
      ) => {
        const registered = { id: opts.id, handler };
        functions.push(registered);
        return registered;
      },
    },
    send: async (name: string, data: Record<string, unknown>) => {
      events.push({ name, data });
    },
  };

  const mails: SentMail[] = [];
  const fakeMail = {
    send: async (mail: SentMail) => {
      mails.push(mail);
    },
  };

  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(InngestService)
    .useValue(fakeInngest)
    .overrideProvider(MailService)
    .useValue(fakeMail)
    .compile();

  const app: INestApplication = moduleRef.createNestApplication({
    bodyParser: false,
  });
  configureApp(app);
  await app.init();

  const connection = app.get<Connection>(getConnectionToken());
  await Promise.all(
    Object.values(connection.models).map((model) => model.init()),
  );

  const server = app.getHttpServer();

  async function createUser(
    email: string,
    password: string,
    role: Role,
    access: { permissions?: AdminPermission[]; isOwnerAdmin?: boolean } = {},
  ) {
    const hashed = await bcrypt.hash(password, 4);
    await app.get(UsersService).create({
      email,
      password: hashed,
      role,
      // The first admin of a company owns the account and keeps every
      // permission; a second admin gets only what it is granted.
      isOwnerAdmin: access.isOwnerAdmin ?? role === Role.ADMIN,
      permissions: access.permissions ?? [],
    });
  }

  async function login(
    email: string,
    password: string,
    roleType?: 'admin' | 'employee',
  ) {
    const agent = request.agent(server);
    const res = await agent
      .post('/api/auth/login')
      .send({ email, password, ...(roleType ? { role_type: roleType } : {}) });
    if (res.status !== 200) {
      throw new Error(
        `Login failed for ${email}: ${res.status} ${JSON.stringify(res.body)}`,
      );
    }
    return agent;
  }

  /** Safe to call twice, and safe to call when a step above failed. */
  async function close() {
    await app.close().catch(() => undefined);
    await mongod.stop().catch(() => undefined);
  }

  return { app, server, events, functions, mails, createUser, login, close };
}
