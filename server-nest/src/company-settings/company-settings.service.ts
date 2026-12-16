import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import type { Connection, Model } from 'mongoose';
import { AuditService } from '../audit/audit.service.js';
import { AuditAction } from '../audit/audit.types.js';
import type { JwtPayload } from '../auth/strategies/jwt.strategy.js';
import { isDuplicateKeyError } from '../common/utils/mongo-errors.js';
import { withTransaction } from '../common/utils/with-transaction.js';
import { isDemoEmail } from '../demo/demo.constants.js';
import {
  DEFAULT_COMPANY_SETTINGS,
  type CompanySettingsValues,
} from './company-settings.defaults.js';
import {
  normalizeSettings,
  settingsChanges,
  settingsProblem,
  withDefaults,
} from './company-settings.rules.js';
import type { UpdateCompanySettingsDto } from './dto/update-company-settings.dto.js';
import { CompanySettings } from './schemas/company-settings.schema.js';

/** How long a read may reuse the last settings before asking the database. */
const CACHE_TTL_MS = 30_000;

@Injectable()
export class CompanySettingsService {
  private readonly cache = new Map<
    boolean,
    { value: CompanySettingsValues; at: number }
  >();

  constructor(
    @InjectModel(CompanySettings.name)
    private readonly settingsModel: Model<CompanySettings>,
    @InjectConnection() private readonly connection: Connection,
    private readonly audit: AuditService,
  ) {}

  /** The settings of the company the given account belongs to. */
  forEmail(email: string) {
    return this.get(isDemoEmail(email));
  }

  async get(isDemo = false): Promise<CompanySettingsValues> {
    const cached = this.cache.get(isDemo);
    if (cached && Date.now() - cached.at < CACHE_TTL_MS) return cached.value;

    const value = await this.load(isDemo);
    this.cache.set(isDemo, { value, at: Date.now() });
    return value;
  }

  /** Creates the record from the shipped defaults when it does not exist yet. */
  async ensureSeeded(isDemo = false) {
    return this.get(isDemo);
  }

  async update(dto: UpdateCompanySettingsDto, actor: JwtPayload) {
    const isDemo = isDemoEmail(actor.email);
    const record = await this.storedRecord(isDemo);
    const current = withDefaults(record.toObject());

    const next = normalizeSettings({
      companyName: dto.companyName ?? current.companyName,
      currency: dto.currency ?? current.currency,
      workdayStart: dto.workdayStart ?? current.workdayStart,
      workdayEnd: dto.workdayEnd ?? current.workdayEnd,
      lateGraceMinutes: dto.lateGraceMinutes ?? current.lateGraceMinutes,
      weekendDays: dto.weekendDays ?? current.weekendDays,
      departments: dto.departments ?? current.departments,
      absencePayDays: dto.absencePayDays ?? current.absencePayDays,
      latenessPolicy: dto.latenessPolicy ?? current.latenessPolicy,
      latenessPayDays: dto.latenessPayDays ?? current.latenessPayDays,
      payrollDaysPerMonth:
        dto.payrollDaysPerMonth ?? current.payrollDaysPerMonth,
    });
    const problem = settingsProblem(next);
    if (problem) throw new BadRequestException(problem);

    const changes = settingsChanges(current, next);
    if (changes.length > 0) {
      await withTransaction(this.connection, async (session) => {
        await this.settingsModel
          .updateOne({ _id: record._id }, { $set: next }, { session })
          .exec();
        await this.audit.record(
          {
            action: AuditAction.COMPANY_SETTINGS_UPDATED,
            actor,
            targetId: record._id,
            targetLabel: next.companyName,
            changes,
          },
          session,
        );
      });
    }

    this.cache.delete(isDemo);
    return { success: true, data: changes.length > 0 ? next : current };
  }

  /** The stored record, seeding it first when the install has none. */
  private async storedRecord(isDemo: boolean) {
    const found = await this.settingsModel.findOne({ isDemo }).exec();
    if (found) return found;

    await this.load(isDemo);
    const seeded = await this.settingsModel.findOne({ isDemo }).exec();
    if (!seeded) {
      throw new BadRequestException('The company settings are not set up yet');
    }
    return seeded;
  }

  private async load(isDemo: boolean): Promise<CompanySettingsValues> {
    const stored = await this.settingsModel.findOne({ isDemo }).lean().exec();
    if (stored) return withDefaults(stored);

    try {
      const [created] = await this.settingsModel.create([
        { ...DEFAULT_COMPANY_SETTINGS, isDemo },
      ]);
      return withDefaults(created.toObject());
    } catch (error) {
      if (!isDuplicateKeyError(error)) throw error;

      // Another instance seeded it first; take theirs.
      const raced = await this.settingsModel.findOne({ isDemo }).lean().exec();
      if (!raced) throw error;
      return withDefaults(raced);
    }
  }
}
