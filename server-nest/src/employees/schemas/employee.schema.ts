import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import mongoose, { type HydratedDocument } from 'mongoose';
import { EmploymentStatus } from '../../common/enums/employment-status.enum.js';

export type EmployeeDocument = HydratedDocument<Employee>;

@Schema({ timestamps: true })
export class Employee {
  @Prop({
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    unique: true,
  })
  userId!: mongoose.Types.ObjectId;

  @Prop({ required: true })
  firstName!: string;

  @Prop({ required: true })
  lastName!: string;

  @Prop({ required: true, unique: true })
  email!: string;

  @Prop({ required: true })
  phone!: string;

  @Prop({ required: true })
  position!: string;

  /** EMP-001: the number the company knows the employee by. */
  @Prop({ type: String, trim: true })
  staffNumber?: string;

  @Prop({
    type: String,
    enum: EmploymentStatus,
    default: EmploymentStatus.ACTIVE,
  })
  employmentStatus!: EmploymentStatus;

  @Prop({ type: Date, required: true })
  joinDate!: Date;

  @Prop({ default: false })
  isDeleted!: boolean;

  @Prop({ default: '' })
  bio!: string;

  @Prop({ type: String, trim: true })
  department?: string;

  @Prop({ type: Boolean, default: false })
  canCheckInAnywhere!: boolean;

  @Prop({
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Employee',
    default: null,
    index: true,
  })
  managerId!: mongoose.Types.ObjectId | null;
}

export const EmployeeSchema = SchemaFactory.createForClass(Employee);

// One employee per number, whatever case it was typed in. Sparse, because a
// record that predates the number has none until the backfill runs.
EmployeeSchema.index(
  { staffNumber: 1 },
  { unique: true, sparse: true, collation: { locale: 'en', strength: 2 } },
);
