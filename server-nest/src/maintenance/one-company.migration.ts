import { Injectable, Logger } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import type { Connection, Model, Types } from 'mongoose';
import { AuditLog } from '../audit/schemas/audit-log.schema.js';
import { CompanySettings } from '../company-settings/schemas/company-settings.schema.js';
import { Holiday } from '../holidays/schemas/holiday.schema.js';
import { Workplace } from '../workplaces/schemas/workplace.schema.js';

/** Where the note that says the cleanup is over lives. */
const MIGRATIONS = 'migrations';
const MARKER = 'one-company-v1';

/** How long the cleanup may hold the process; a slow database retries later. */
const BUDGET_MS = 20_000;

/**
 * The database used to hold two companies: the owner's own and a separate one
 * behind the demo accounts. They are one company now, so this takes away what
 * belonged only to the second one.
 *
 * It runs once per database and never on the way up: the server is listening
 * before it starts, every step is guarded on its own, and a step that fails is
 * logged and tried again on the next start. Nothing here can keep the API from
 * answering, and nothing here runs twice.
 */
@Injectable()
export class OneCompanyMigration {
  private readonly logger = new Logger(OneCompanyMigration.name);

  constructor(
    @InjectConnection() private readonly connection: Connection,
    @InjectModel(CompanySettings.name)
    private readonly settings: Model<CompanySettings>,
    @InjectModel(Workplace.name) private readonly workplaces: Model<Workplace>,
    @InjectModel(Holiday.name) private readonly holidays: Model<Holiday>,
    @InjectModel(AuditLog.name) private readonly auditLogs: Model<AuditLog>,
  ) {}

  /**
   * Runs the cleanup in the background. It never throws and never blocks the
   * server: a failure is logged and retried on the next start.
   */
  async start() {
    if (process.env.ONE_COMPANY_MIGRATION === 'off') {
      this.logger.warn(
        'One-company cleanup skipped because ONE_COMPANY_MIGRATION=off',
      );
      return;
    }

    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const finished = await Promise.race([
        this.run().then(() => true),
        new Promise<boolean>((resolve) => {
          timer = setTimeout(() => resolve(false), BUDGET_MS);
        }),
      ]);
      if (!finished) {
        this.logger.warn(
          `One-company cleanup did not finish in ${BUDGET_MS} ms; it will run again on the next start`,
        );
      }
    } catch (error) {
      this.logger.error(
        `One-company cleanup stopped and will run again on the next start: ${describe(error)}`,
      );
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  /** The cleanup itself: safe to call again, and a no-op once it is done. */
  async run() {
    if (await this.isDone()) return;

    await this.dropOldFlagIndexes();
    await this.removeDemoRows();
    await this.collapseSettings();
    await this.forgetFlag();
    await this.keepOneOfEach();
    await this.createIndexes();
    await this.markDone();
  }

  private notes() {
    return this.connection.collection<{ _id: string; at?: Date }>(MIGRATIONS);
  }

  private async isDone() {
    try {
      return (await this.notes().findOne({ _id: MARKER })) !== null;
    } catch (error) {
      this.logger.warn(`Could not read the cleanup note: ${describe(error)}`);
      return false;
    }
  }

  private async markDone() {
    try {
      await this.notes().updateOne(
        { _id: MARKER },
        { $set: { at: new Date() } },
        { upsert: true },
      );
    } catch (error) {
      this.logger.warn(`Could not write the cleanup note: ${describe(error)}`);
    }
  }

  /**
   * The flag used to be part of a unique index on every one of these
   * collections. Taking it off two rows that share a name, a day or nothing at
   * all would then be refused, so the old indexes go first.
   */
  private async dropOldFlagIndexes() {
    for (const model of [this.settings, this.workplaces, this.holidays]) {
      try {
        const indexes = await model.collection.indexes();
        for (const index of indexes) {
          const keys = Object.keys(index.key ?? {});
          if (!index.name || index.name === '_id_') continue;
          if (!keys.includes('isDemo')) continue;
          try {
            await model.collection.dropIndex(index.name);
            this.logger.log(
              `Dropped the old index ${index.name} of ${model.modelName}`,
            );
          } catch (error) {
            this.logger.warn(
              `Could not drop the old index ${index.name} of ${model.modelName}: ${describe(error)}`,
            );
          }
        }
      } catch (error) {
        this.logger.warn(
          `Could not read the indexes of ${model.modelName}: ${describe(error)}`,
        );
      }
    }
  }

  private async removeDemoRows() {
    let dropped = 0;
    for (const model of [this.settings, this.workplaces, this.holidays]) {
      try {
        const result = await model.collection.deleteMany({ isDemo: true });
        dropped += result.deletedCount ?? 0;
      } catch (error) {
        this.logger.warn(
          `Could not remove the demo rows of ${model.modelName}: ${describe(error)}`,
        );
      }
    }
    if (dropped > 0) {
      this.logger.log(`Removed ${dropped} row(s) of the old demo company`);
    }
  }

  /** One settings record: the oldest one wins and the rest go. */
  private async collapseSettings() {
    try {
      const records = await this.settings
        .find({})
        .sort({ createdAt: 1, _id: 1 })
        .select('_id')
        .lean()
        .exec();
      if (records.length <= 1) return;

      const extra = records.slice(1).map((record) => record._id);
      await this.settings.deleteMany({ _id: { $in: extra } });
      this.logger.log(
        `Kept one company settings record, removed ${extra.length}`,
      );
    } catch (error) {
      this.logger.warn(
        `Could not leave one settings record: ${describe(error)}`,
      );
    }
  }

  /**
   * The flag that told the two companies apart has no reader any more. Written
   * through the raw collection: the field is not in the schemas any more, and
   * Mongoose would drop the update for that reason.
   */
  private async forgetFlag() {
    for (const model of [
      this.settings,
      this.workplaces,
      this.holidays,
      this.auditLogs,
    ]) {
      try {
        await model.collection.updateMany(
          { isDemo: { $exists: true } },
          { $unset: { isDemo: '' } },
        );
      } catch (error) {
        this.logger.warn(
          `Could not clear the old flag on ${model.modelName}: ${describe(error)}`,
        );
      }
    }
  }

  /**
   * The uniqueness these collections keep now is on the name and the day, so
   * two rows that share one would stop the index from being built. The oldest
   * row of each keeps its place.
   */
  private async keepOneOfEach() {
    await this.keepOldest(this.workplaces, 'name');
    await this.keepOldest(this.holidays, 'date');
  }

  private async keepOldest<T>(model: Model<T>, field: 'name' | 'date') {
    try {
      const groups = (await model.collection
        .aggregate([
          { $sort: { createdAt: 1, _id: 1 } },
          {
            $group: {
              _id: `$${field}`,
              ids: { $push: '$_id' },
              count: { $sum: 1 },
            },
          },
          { $match: { count: { $gt: 1 } } },
        ])
        .toArray()) as Array<{ ids: Types.ObjectId[]; count: number }>;

      for (const group of groups) {
        const extra = group.ids.slice(1) as Types.ObjectId[];
        if (extra.length === 0) continue;
        await model.collection.deleteMany({ _id: { $in: extra } });
        this.logger.log(
          `Removed ${extra.length} duplicate ${model.modelName} row(s)`,
        );
      }
    } catch (error) {
      this.logger.warn(
        `Could not remove the duplicate ${model.modelName} rows: ${describe(error)}`,
      );
    }
  }

  private async createIndexes() {
    for (const model of [this.settings, this.workplaces, this.holidays]) {
      try {
        await model.createIndexes();
      } catch (error) {
        this.logger.warn(
          `Could not build the indexes of ${model.modelName}: ${describe(error)}`,
        );
      }
    }
  }
}

function describe(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}
