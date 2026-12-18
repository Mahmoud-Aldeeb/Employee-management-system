import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectConnection } from '@nestjs/mongoose';
import bcrypt from 'bcrypt';
import { randomUUID } from 'crypto';
import type { Connection } from 'mongoose';
import type { JwtPayload } from '../auth/strategies/jwt.strategy.js';
import { CompanySettingsService } from '../company-settings/company-settings.service.js';
import { DocumentStorageService } from '../documents/document-storage.service.js';
import { UsersService } from '../users/users.service.js';
import { identityOf } from '../auth/admin-access.js';
import { buildDemoDataset } from './demo-dataset.js';
import { DemoDataStore } from './demo-data.store.js';
import {
  DEMO_ADMIN_EMAIL,
  DEMO_EMPLOYEE_EMAIL,
  type DemoRole,
} from './demo.constants.js';

@Injectable()
export class DemoService {
  private readonly logger = new Logger(DemoService.name);

  constructor(
    private readonly config: ConfigService,
    private readonly users: UsersService,
    private readonly storage: DocumentStorageService,
    private readonly store: DemoDataStore,
    private readonly settings: CompanySettingsService,
    @InjectConnection() private readonly connection: Connection,
  ) {}

  isEnabled() {
    return this.config.get<boolean>('DEMO_MODE') === true;
  }

  /** Puts the sample data in place the first time a visitor arrives. */
  async ensureSeeded() {
    this.assertEnabled();
    const admin = await this.users.findByEmail(DEMO_ADMIN_EMAIL);
    if (!admin) await this.rebuild();
  }

  /**
   * Rebuilds the company from the sample data: the same employees, shifts,
   * leaves, payslips and history every time, dated from today. Admin accounts
   * survive, so the owner keeps signing in with the same email and password.
   */
  async rebuild() {
    this.assertEnabled();
    const passwordHash = await bcrypt.hash(randomUUID(), 10);
    const dataset = buildDemoDataset({ now: new Date(), passwordHash });
    const session = await this.connection.startSession();
    let files: string[] = [];

    try {
      await session.withTransaction(async () => {
        files = await this.store.clear(session);
        await this.store.insert(dataset, session);
      });
    } finally {
      await session.endSession();
    }

    // The rows went with the transaction; the bytes go now, and a file that
    // cannot be removed is only a warning, never a failed rebuild.
    await Promise.all(
      files.map((file) =>
        this.storage.remove(file).catch((error: unknown) => {
          this.logger.warn(`Could not remove ${file}: ${String(error)}`);
        }),
      ),
    );

    this.settings.invalidate();
    this.logger.log(`Demo data rebuilt: ${dataset.employees.length} employees`);
    return { employees: dataset.employees.length };
  }

  async findAccount(role: DemoRole): Promise<JwtPayload> {
    const email = role === 'admin' ? DEMO_ADMIN_EMAIL : DEMO_EMPLOYEE_EMAIL;
    const user = await this.users.findByEmail(email);
    if (!user)
      throw new ServiceUnavailableException('Demo data is not available');

    return identityOf(user);
  }

  /**
   * The sample rows are only ever written from here, so the flag is checked
   * here too: a caller's own check would leave the next caller free to wipe the
   * company's data with the demo switched off.
   */
  private assertEnabled() {
    if (!this.isEnabled())
      throw new ServiceUnavailableException('Demo mode is disabled');
  }
}
