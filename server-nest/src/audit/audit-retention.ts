import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import { AuditLog } from './schemas/audit-log.schema.js';

const RETENTION_SECONDS = 180 * 24 * 60 * 60;

@Injectable()
export class AuditRetention implements OnApplicationBootstrap {
  private readonly logger = new Logger(AuditRetention.name);

  constructor(
    @InjectModel(AuditLog.name) private readonly logs: Model<AuditLog>,
    private readonly config: ConfigService,
  ) {}

  async onApplicationBootstrap() {
    try {
      if (this.config.get<boolean>('DEMO_MODE') === true) {
        await this.logs.collection.createIndex(
          { createdAt: 1 },
          { expireAfterSeconds: RETENTION_SECONDS },
        );
        return;
      }

      const indexes = await this.logs.collection.indexes().catch(() => []);
      const expiring = indexes.filter(
        (index) => index.expireAfterSeconds !== undefined && index.name,
      );
      for (const index of expiring) {
        await this.logs.collection.dropIndex(index.name!);
      }
      if (expiring.length > 0) {
        this.logger.log('Audit records no longer expire');
      }
    } catch (error) {
      this.logger.warn(`Audit retention was left as it is: ${String(error)}`);
    }
  }
}
