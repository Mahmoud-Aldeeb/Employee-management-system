import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import type { Connection, Model } from 'mongoose';
import { AuditService } from '../audit/audit.service.js';
import { AuditAction } from '../audit/audit.types.js';
import type { JwtPayload } from '../auth/strategies/jwt.strategy.js';
import { isDuplicateKeyError } from '../common/utils/mongo-errors.js';
import { withTransaction } from '../common/utils/with-transaction.js';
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
  private cache?: { value: CompanySettingsValues; at: number };

  constructor(
    @InjectModel(CompanySettings.name)
    private readonly settingsModel: Model<CompanySettings>,
    @InjectConnection() private readonly connection: Connection,
    private readonly audit: AuditService,
  ) {}

  async get(): Promise<CompanySettingsValues> {
    if (this.cache && Date.now() - this.cache.at < CACHE_TTL_MS)
      return this.cache.value;

    const value = await this.load();
    this.cache = { value, at: Date.now() };
    return value;
  }

  /** Creates the record from the shipped defaults when it does not exist yet. */
  async ensureSeeded() {
    return this.get();
  }

  /** Drops the cached copy, so the next read sees what is stored now. */
  invalidate() {
    this.cache = undefined;
  }

  async update(dto: UpdateCompanySettingsDto, actor: JwtPayload) {
    const record = await this.storedRecord();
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
      payrollMonthBasis: dto.payrollMonthBasis ?? current.payrollMonthBasis,
      payrollDaysPerMonth:
        dto.payrollDaysPerMonth ?? current.payrollDaysPerMonth,
      leaveAnnualFirstYear:
        dto.leaveAnnualFirstYear ?? current.leaveAnnualFirstYear,
      leaveAnnualStandard:
        dto.leaveAnnualStandard ?? current.leaveAnnualStandard,
      leaveAnnualSenior: dto.leaveAnnualSenior ?? current.leaveAnnualSenior,
      leaveSeniorAfterYears:
        dto.leaveSeniorAfterYears ?? current.leaveSeniorAfterYears,
      leaveAnnualWaitingMonths:
        dto.leaveAnnualWaitingMonths ?? current.leaveAnnualWaitingMonths,
      leaveCasualPerYear: dto.leaveCasualPerYear ?? current.leaveCasualPerYear,
      leaveCasualMaxPerRequest:
        dto.leaveCasualMaxPerRequest ?? current.leaveCasualMaxPerRequest,
      leaveCarryOverEnabled:
        dto.leaveCarryOverEnabled ?? current.leaveCarryOverEnabled,
      leaveCarryOverMaxDays:
        dto.leaveCarryOverMaxDays ?? current.leaveCarryOverMaxDays,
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

    this.invalidate();
    return { success: true, data: changes.length > 0 ? next : current };
  }

  /** The stored record, seeding it first when the install has none. */
  private async storedRecord() {
    const found = await this.settingsModel
      .findOne({})
      .sort({ createdAt: 1, _id: 1 })
      .exec();
    if (found) return found;

    await this.load();
    const seeded = await this.settingsModel
      .findOne({})
      .sort({ createdAt: 1, _id: 1 })
      .exec();
    if (!seeded) {
      throw new BadRequestException('The company settings are not set up yet');
    }
    return seeded;
  }

  private async load(): Promise<CompanySettingsValues> {
    const stored = await this.settingsModel
      .findOne({})
      .sort({ createdAt: 1, _id: 1 })
      .lean()
      .exec();
    if (stored) return withDefaults(stored);

    try {
      const [created] = await this.settingsModel.create([
        { ...DEFAULT_COMPANY_SETTINGS },
      ]);
      return withDefaults(created.toObject());
    } catch (error) {
      if (!isDuplicateKeyError(error)) throw error;

      // Another instance seeded it first; take theirs.
      const raced = await this.settingsModel
        .findOne({})
        .sort({ createdAt: 1, _id: 1 })
        .lean()
        .exec();
      if (!raced) throw error;
      return withDefaults(raced);
    }
  }
}
