import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import mongoose, { type HydratedDocument } from 'mongoose';

export type LeaveAllowanceDocument = HydratedDocument<LeaveAllowance>;

/**
 * A year's allowance an admin fixed for one employee, standing in place of the
 * computed entitlement until it is cleared.
 */
@Schema({ timestamps: true })
export class LeaveAllowance {
  @Prop({
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Employee',
    required: true,
  })
  employeeId!: mongoose.Types.ObjectId;

  @Prop({ type: Number, required: true })
  year!: number;

  @Prop({ type: Number, required: true, min: 0 })
  days!: number;

  @Prop({ type: String, required: true, trim: true })
  reason!: string;

  @Prop({ type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true })
  setById!: mongoose.Types.ObjectId;

  @Prop({ type: String, required: true })
  setByEmail!: string;

  createdAt!: Date;
  updatedAt!: Date;
}

export const LeaveAllowanceSchema =
  SchemaFactory.createForClass(LeaveAllowance);

LeaveAllowanceSchema.index({ employeeId: 1, year: 1 }, { unique: true });
