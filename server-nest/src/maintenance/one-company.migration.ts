import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import { AuditLog } from '../audit/schemas/audit-log.schema.js';
import { CompanySettings } from '../company-settings/schemas/company-settings.schema.js';
import { Holiday } from '../holidays/schemas/holiday.schema.js';
import { Workplace } from '../workplaces/schemas/workplace.schema.js';

/**
 * The database used to hold two companies: the owner's own and a separate one
 * behind the demo accounts. They are one company now, so this takes away what
 * belonged only to the second one.
 *
 * It runs on every boot and writes nothing once the leftovers are gone: the
 * settings, locations and holidays the demo company kept, the flag that told
 * them apart on the history, and any second settings record.
 */
@Injectable()
export class OneCompanyMigration implements OnApplicationBootstrap {
  private readonly logger = new Logger(OneCompanyMigration.name);

  constructor(
    @InjectModel(CompanySettings.name)
    private readonly settings: Model<CompanySettings>,
    @InjectModel(Workplace.name) private readonly workplaces: Model<Workplace>,
    @InjectModel(Holiday.name) private readonly holidays: Model<Holiday>,
    @InjectModel(AuditLog.name) private readonly auditLogs: Model<AuditLog>,
  ) {}

  async onApplicationBootstrap() {
    await this.run();
  }

  async run() {
    const [settings, workplaces, holidays] = await Promise.all([
      this.settings.deleteMany({ isDemo: true }),
      this.workplaces.deleteMany({ isDemo: true }),
      this.holidays.deleteMany({ isDemo: true }),
    ]);
    // The flag that told the two companies apart has no reader any more.
    // Written through the raw collection: the field is not in the schemas any
    // more, and Mongoose would drop the update for that reason.
    await Promise.all(
      [this.settings, this.workplaces, this.holidays, this.auditLogs].map(
        (model) =>
          model.collection.updateMany(
            { isDemo: { $exists: true } },
            { $unset: { isDemo: '' } },
          ),
      ),
    );

    const dropped =
      (settings.deletedCount ?? 0) +
      (workplaces.deletedCount ?? 0) +
      (holidays.deletedCount ?? 0);
    if (dropped > 0) {
      this.logger.log(`Removed ${dropped} row(s) of the old demo company`);
    }

    await this.collapseSettings();

    // The uniqueness these collections now keep is on the name and the day, and
    // the rows that stood in the way are gone, so this is the moment to build
    // it.
    for (const model of [this.settings, this.workplaces, this.holidays]) {
      try {
        await model.createIndexes();
      } catch (error) {
        this.logger.warn(
          `Could not build the indexes of ${model.modelName}: ${String(error)}`,
        );
      }
    }
  }

  /** One settings record: the oldest one wins and the rest go. */
  private async collapseSettings() {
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
  }
}
