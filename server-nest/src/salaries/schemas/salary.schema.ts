import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import mongoose, { type HydratedDocument } from 'mongoose';
import { SalaryComponentBasis } from '../../common/enums/salary-component-basis.enum.js';
import { SalaryComponentKind } from '../../common/enums/salary-component-kind.enum.js';

export type SalaryDocument = HydratedDocument<Salary>;

/** One named line of a salary, stored as it was entered. */
@Schema({ _id: false })
export class SalaryComponentEntry {
  @Prop({ required: true, trim: true })
  name!: string;

  @Prop({
    type: String,
    required: true,
    enum: Object.values(SalaryComponentKind),
  })
  kind!: SalaryComponentKind;

  @Prop({
    type: String,
    required: true,
    enum: Object.values(SalaryComponentBasis),
  })
  basis!: SalaryComponentBasis;

  /** An amount in the company currency, or a percentage of the basic salary. */
  @Prop({ type: Number, required: true, min: 0 })
  value!: number;
}

export const SalaryComponentEntrySchema =
  SchemaFactory.createForClass(SalaryComponentEntry);

@Schema({ timestamps: true })
export class Salary {
  @Prop({
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Employee',
    required: true,
    unique: true,
  })
  employeeId!: mongoose.Types.ObjectId;

  @Prop({ type: Number, default: 0, min: 0 })
  basicSalary!: number;

  /**
   * Everything the pay is made of beyond the basic salary: the allowances that
   * add to it and the insurance, tax or loan that take from it, each with its
   * own name. Empty on a salary that is only a basic figure.
   */
  @Prop({ type: [SalaryComponentEntrySchema], default: [] })
  components!: SalaryComponentEntry[];

  /**
   * The two figures a salary was stored as before components existed. They are
   * only read: a record written before the change keeps its net pay through
   * them until the migration turns them into components.
   */
  @Prop({ type: Number, default: 0, min: 0 })
  allowances?: number;

  @Prop({ type: Number, default: 0, min: 0 })
  deductions?: number;
}

export const SalarySchema = SchemaFactory.createForClass(Salary);
