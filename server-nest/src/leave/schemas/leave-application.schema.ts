import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import mongoose, { type HydratedDocument } from 'mongoose';
import { LeaveStatus } from '../../common/enums/leave-status.enum.js';
import { LeaveType } from '../../common/enums/leave-type.enum.js';
import { ApprovalStep, ApprovalStepSchema } from './approval-step.schema.js';
import {
  LeaveCancellation,
  LeaveCancellationSchema,
} from './leave-cancellation.schema.js';

export type LeaveApplicationDocument = HydratedDocument<LeaveApplication>;

@Schema({ timestamps: true })
export class LeaveApplication {
  @Prop({
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Employee',
    required: true,
  })
  employeeId!: mongoose.Types.ObjectId;

  @Prop({ type: String, enum: LeaveType, required: true })
  type!: LeaveType;

  @Prop({ type: Date, required: true })
  startDate!: Date;

  @Prop({ type: Date, required: true })
  endDate!: Date;

  @Prop({ required: true })
  reason!: string;

  @Prop({ type: String, enum: LeaveStatus, default: LeaveStatus.PENDING })
  status!: LeaveStatus;

  @Prop({ type: [ApprovalStepSchema], default: [] })
  approvals!: ApprovalStep[];

  @Prop({
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Employee',
    default: null,
  })
  currentApproverId!: mongoose.Types.ObjectId | null;

  /** Set once the leave stops counting: withdrawn or cancellation approved. */
  @Prop({ type: Date, default: null })
  cancelledAt!: Date | null;

  @Prop({ type: LeaveCancellationSchema, default: null })
  cancellation!: LeaveCancellation | null;

  createdAt!: Date;
}

export const LeaveApplicationSchema =
  SchemaFactory.createForClass(LeaveApplication);
LeaveApplicationSchema.index({ currentApproverId: 1, status: 1 });
LeaveApplicationSchema.index({ 'approvals.approverId': 1 });
LeaveApplicationSchema.index({ 'cancellation.currentApproverId': 1 });
LeaveApplicationSchema.index({ 'cancellation.approvals.approverId': 1 });
LeaveApplicationSchema.index({ createdAt: -1, _id: -1 });
LeaveApplicationSchema.index({ employeeId: 1, createdAt: -1 });
