import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type { HydratedDocument } from 'mongoose';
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

  @Prop({ default: false })
  isDemo!: boolean;

  createdAt!: Date;
  updatedAt!: Date;
}

export const CompanySettingsSchema =
  SchemaFactory.createForClass(CompanySettings);

CompanySettingsSchema.index({ isDemo: 1 }, { unique: true });
