import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import mongoose, { type HydratedDocument } from 'mongoose';

export type PayslipDocument = HydratedDocument<Payslip>;

/** One line of a payslip: what it is for, the working, and the money. */
@Schema({ _id: false })
export class PayslipLine {
  @Prop({ required: true })
  label!: string;

  @Prop({ default: '' })
  detail!: string;

  @Prop({ type: Number, required: true })
  amount!: number;
}

export const PayslipLineSchema = SchemaFactory.createForClass(PayslipLine);

@Schema({ timestamps: true })
export class Payslip {
  @Prop({
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Employee',
    required: true,
  })
  employeeId!: mongoose.Types.ObjectId;

  /** The staff number at issue: an edited number does not rewrite a payslip. */
  @Prop({ type: String, trim: true })
  staffNumber?: string;

  @Prop({ required: true })
  month!: number;

  @Prop({ required: true })
  year!: number;

  @Prop({ required: true })
  basicSalary!: number;

  /** What the basic came to for a partial month; absent on a full one. */
  @Prop({ type: Number, default: null })
  paidBasicSalary?: number | null;

  /** The days a partial month paid for, and the days it is counted as. */
  @Prop({ type: Number, default: null })
  paidDays?: number | null;

  @Prop({ type: Number, default: null })
  basisDays?: number | null;

  /** What the earning lines came to. */
  @Prop({ default: 0 })
  allowances!: number;

  /** Every deduction, the reasons below included. */
  @Prop({ default: 0 })
  deductions!: number;

  @Prop({ required: true })
  netSalary!: number;

  @Prop({ type: Number, default: 0 })
  absenceDeduction!: number;

  @Prop({ type: Number, default: 0 })
  latenessDeduction!: number;

  @Prop({ type: Number, default: 0 })
  absentDays!: number;

  @Prop({ type: Number, default: 0 })
  lateDays!: number;

  @Prop({ type: Number, default: 0 })
  lateMinutes!: number;

  /**
   * The earning side of the pay, one named line per component, so a payslip
   * says what the money was for instead of one "allowances" figure.
   */
  @Prop({ type: [PayslipLineSchema], default: [] })
  earningLines!: PayslipLine[];

  /** Every reason money was taken off, the salary's own lines included. */
  @Prop({ type: [PayslipLineSchema], default: [] })
  deductionLines!: PayslipLine[];

  /** `payroll-run` for a monthly run, `manual` for one typed in. */
  @Prop({ type: String, default: 'manual' })
  source!: string;
}

export const PayslipSchema = SchemaFactory.createForClass(Payslip);
PayslipSchema.index({ employeeId: 1, month: 1, year: 1 }, { unique: true });
// A payroll run reads the payslips of one month to see what is already decided.
PayslipSchema.index({ month: 1, year: 1 });
