import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import mongoose from 'mongoose';
import { LeaveStatus } from '../../common/enums/leave-status.enum.js';
import { ApprovalStep, ApprovalStepSchema } from './approval-step.schema.js';

/**
 * A cancellation of a leave that was already approved: the employee asks for
 * it and the same managers who approve leave decide. It lives beside the leave
 * so the original approval trail stays untouched.
 */
@Schema({ _id: false })
export class LeaveCancellation {
  @Prop({ type: String, enum: LeaveStatus, default: LeaveStatus.PENDING })
  status!: LeaveStatus;

  @Prop({ type: Date, required: true })
  requestedAt!: Date;

  @Prop({ type: String, default: '' })
  reason!: string;

  /** The employee withdrew a request that was still waiting, so nobody decided. */
  @Prop({ type: Boolean, default: false })
  withdrawn!: boolean;

  @Prop({ type: [ApprovalStepSchema], default: [] })
  approvals!: ApprovalStep[];

  @Prop({
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Employee',
    default: null,
  })
  currentApproverId!: mongoose.Types.ObjectId | null;

  @Prop({ type: Date, default: null })
  decidedAt!: Date | null;
}

export const LeaveCancellationSchema =
  SchemaFactory.createForClass(LeaveCancellation);
