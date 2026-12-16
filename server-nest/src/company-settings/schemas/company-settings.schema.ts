import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type { HydratedDocument } from 'mongoose';
import { LatenessPolicy } from '../../common/enums/lateness-policy.enum.js';
import { DEFAULT_COMPANY_SETTINGS } from '../company-settings.defaults.js';

export type CompanySettingsDocument = HydratedDocument<CompanySettings>;

/**
 * One record per installation: `isDemo` false for the real company and true
 * for the demo accounts, so a demo visitor cannot change the real settings.
 */
@Schema({ timestamps: true })
export class CompanySettings {
  @Prop({ required: true, trim: true })
  companyName!: string;

  @Prop({
    type: String,
    required: true,
    trim: true,
    uppercase: true,
    default: DEFAULT_COMPANY_SETTINGS.currency,
  })
  currency!: string;

  @Prop({ required: true })
  workdayStart!: string;

  @Prop({ required: true })
  workdayEnd!: string;

  @Prop({ type: Number, required: true, min: 0, max: 120 })
  lateGraceMinutes!: number;

  @Prop({
    type: [Number],
    required: true,
    default: () => [...DEFAULT_COMPANY_SETTINGS.weekendDays],
  })
  weekendDays!: number[];

  @Prop({
    type: [String],
    required: true,
    default: () => [...DEFAULT_COMPANY_SETTINGS.departments],
  })
  departments!: string[];

  @Prop({ type: Number, required: true, min: 0, max: 31, default: 0 })
  absencePayDays!: number;

  @Prop({
    type: String,
    enum: Object.values(LatenessPolicy),
    required: true,
    default: LatenessPolicy.NONE,
  })
  latenessPolicy!: LatenessPolicy;

  @Prop({ type: Number, required: true, min: 0, max: 31, default: 0 })
  latenessPayDays!: number;

  @Prop({ type: Number, required: true, min: 1, max: 31, default: 30 })
  payrollDaysPerMonth!: number;

  @Prop({ default: false })
  isDemo!: boolean;

  createdAt!: Date;
  updatedAt!: Date;
}

export const CompanySettingsSchema =
  SchemaFactory.createForClass(CompanySettings);

CompanySettingsSchema.index({ isDemo: 1 }, { unique: true });
