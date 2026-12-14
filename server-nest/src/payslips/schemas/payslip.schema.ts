import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import mongoose, { type HydratedDocument } from 'mongoose';

export type PayslipDocument = HydratedDocument<Payslip>;

/** One reason on a payslip, with the amount it took off. */
@Schema({ _id: false })
export class PayslipDeductionLine {
  @Prop({ required: true })
  label!: string;

  @Prop({ default: '' })
  detail!: string;

  @Prop({ type: Number, required: true })
  amount!: number;
}

export const PayslipDeductionLineSchema =
  SchemaFactory.createForClass(PayslipDeductionLine);

@Schema({ timestamps: true })
export class Payslip {
  @Prop({
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Employee',
    required: true,
  })
  employeeId!: mongoose.Types.ObjectId;

  @Prop({ required: true })
  month!: number;

  @Prop({ required: true })
  year!: number;

  @Prop({ required: true })
  basicSalary!: number;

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

  @Prop({ type: [PayslipDeductionLineSchema], default: [] })
  deductionLines!: PayslipDeductionLine[];

  /** `payroll-run` for a monthly run, `manual` for one typed in. */
  @Prop({ type: String, default: 'manual' })
  source!: string;
}

export const PayslipSchema = SchemaFactory.createForClass(Payslip);
PayslipSchema.index({ employeeId: 1, month: 1, year: 1 }, { unique: true });
// A payroll run reads the payslips of one month to see what is already decided.
PayslipSchema.index({ month: 1, year: 1 });
