import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type { HydratedDocument } from 'mongoose';
import { LatenessPolicy } from '../../common/enums/lateness-policy.enum.js';
import { PayrollMonthBasis } from '../../common/enums/payroll-month-basis.enum.js';
import {
  MAX_LEAVE_DAYS,
  MAX_LEAVE_WAITING_MONTHS,
  MAX_SENIOR_YEARS,
} from '../company-settings.rules.js';
import { DEFAULT_COMPANY_SETTINGS } from '../company-settings.defaults.js';

export type CompanySettingsDocument = HydratedDocument<CompanySettings>;

/**
 * One record per installation: the company's own settings. Everything the app
 * reads lives on that single record, and the nightly rebuild puts the shipped
 * defaults back.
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

  @Prop({
    type: String,
    enum: Object.values(PayrollMonthBasis),
    required: true,
    default: DEFAULT_COMPANY_SETTINGS.payrollMonthBasis,
  })
  payrollMonthBasis!: PayrollMonthBasis;

  @Prop({ type: Number, required: true, min: 1, max: 31, default: 30 })
  payrollDaysPerMonth!: number;

  @Prop({
    type: Number,
    required: true,
    min: 0,
    max: MAX_LEAVE_DAYS,
    default: DEFAULT_COMPANY_SETTINGS.leaveAnnualFirstYear,
  })
  leaveAnnualFirstYear!: number;

  @Prop({
    type: Number,
    required: true,
    min: 0,
    max: MAX_LEAVE_DAYS,
    default: DEFAULT_COMPANY_SETTINGS.leaveAnnualStandard,
  })
  leaveAnnualStandard!: number;

  @Prop({
    type: Number,
    required: true,
    min: 0,
    max: MAX_LEAVE_DAYS,
    default: DEFAULT_COMPANY_SETTINGS.leaveAnnualSenior,
  })
  leaveAnnualSenior!: number;

  @Prop({
    type: Number,
    required: true,
    min: 1,
    max: MAX_SENIOR_YEARS,
    default: DEFAULT_COMPANY_SETTINGS.leaveSeniorAfterYears,
  })
  leaveSeniorAfterYears!: number;

  @Prop({
    type: Number,
    required: true,
    min: 0,
    max: MAX_LEAVE_WAITING_MONTHS,
    default: DEFAULT_COMPANY_SETTINGS.leaveAnnualWaitingMonths,
  })
  leaveAnnualWaitingMonths!: number;

  @Prop({
    type: Number,
    required: true,
    min: 0,
    max: MAX_LEAVE_DAYS,
    default: DEFAULT_COMPANY_SETTINGS.leaveCasualPerYear,
  })
  leaveCasualPerYear!: number;

  @Prop({
    type: Number,
    required: true,
    min: 0,
    max: MAX_LEAVE_DAYS,
    default: DEFAULT_COMPANY_SETTINGS.leaveCasualMaxPerRequest,
  })
  leaveCasualMaxPerRequest!: number;

  @Prop({
    type: Boolean,
    required: true,
    default: DEFAULT_COMPANY_SETTINGS.leaveCarryOverEnabled,
  })
  leaveCarryOverEnabled!: boolean;

  @Prop({
    type: Number,
    required: true,
    min: 0,
    max: MAX_LEAVE_DAYS,
    default: DEFAULT_COMPANY_SETTINGS.leaveCarryOverMaxDays,
  })
  leaveCarryOverMaxDays!: number;

  createdAt!: Date;
  updatedAt!: Date;
}

export const CompanySettingsSchema =
  SchemaFactory.createForClass(CompanySettings);
