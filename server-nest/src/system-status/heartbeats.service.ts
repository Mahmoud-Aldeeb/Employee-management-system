import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import { SystemHeartbeat } from './schemas/system-heartbeat.schema.js';

export type HeartbeatOutcome = 'ok' | 'failed' | 'skipped';

export interface HeartbeatView {
  key: string;
  ranAt: Date;
  outcome: HeartbeatOutcome;
  detail: string;
}

@Injectable()
export class HeartbeatsService {
  private readonly logger = new Logger(HeartbeatsService.name);

  constructor(
    @InjectModel(SystemHeartbeat.name)
    private readonly model: Model<SystemHeartbeat>,
  ) {}

  /**
   * Records that a piece of machinery ran. It never throws: a heartbeat that
   * cannot be written must not fail the job it is describing.
   */
  async record(key: string, outcome: HeartbeatOutcome, detail = '') {
    try {
      await this.model
        .updateOne(
          { key },
          { $set: { ranAt: new Date(), outcome, detail: detail.slice(0, 200) } },
          { upsert: true },
        )
        .exec();
    } catch (error) {
      this.logger.warn(`Could not record the ${key} heartbeat: ${String(error)}`);
    }
  }

  async all(): Promise<Map<string, HeartbeatView>> {
    const rows = (await this.model
      .find({})
      .lean()
      .exec()) as unknown as (HeartbeatView & { _id: unknown })[];
    return new Map(rows.map((row) => [row.key, row]));
  }

  async of(key: string): Promise<HeartbeatView | null> {
    return (await this.model
      .findOne({ key })
      .lean()
      .exec()) as unknown as HeartbeatView | null;
  }
}
