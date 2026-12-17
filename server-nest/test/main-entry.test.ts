import { beforeEach, describe, expect, it, vi } from 'vitest';

const listen = vi.fn();
const use = vi.fn();
const get = vi.fn();

vi.mock('@nestjs/core', () => ({
  NestFactory: {
    create: vi.fn(async () => ({ get, use, listen })),
  },
}));
vi.mock('../src/app.module.js', () => ({ AppModule: class AppModule {} }));
vi.mock('../src/app.setup.js', () => ({ configureApp: vi.fn() }));
vi.mock('../src/inngest/inngest.service.js', () => ({
  InngestService: class InngestService {},
}));
vi.mock('../src/inngest/inngest-functions.service.js', () => ({
  InngestFunctionsService: class InngestFunctionsService {},
}));
vi.mock('inngest/express', () => ({ serve: vi.fn(() => () => undefined) }));

/**
 * The API starts because this file is loaded, and by nothing else.
 *
 * Vercel builds the Nest app as one Vercel Function that imports the entry
 * point; it never runs `node dist/main.js`. A start guarded on `process.argv[1]`
 * therefore never ran there, the function had no server, and every request
 * answered 500 FUNCTION_INVOCATION_FAILED while the build stayed green.
 */
describe('the entry point', () => {
  beforeEach(() => {
    listen.mockReset().mockResolvedValue(undefined);
    use.mockReset();
    get.mockImplementation((token: { name?: string }) => {
      switch (token?.name) {
        case 'ConfigService':
          return { getOrThrow: () => 4000 };
        case 'InngestService':
          return { client: {} };
        case 'InngestFunctionsService':
          return { getFunctions: () => [] };
        default:
          // The background jobs.
          return { start: () => Promise.resolve() };
      }
    });
  });

  it('listens when the module is imported, as the platform imports it', async () => {
    expect(listen).not.toHaveBeenCalled();

    await import('../src/main.js');

    await vi.waitFor(() => expect(listen).toHaveBeenCalledWith(4000));
  });
});
