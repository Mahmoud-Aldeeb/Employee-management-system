import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import mongoose from 'mongoose';
import { LeaveStatus } from '../../common/enums/leave-status.enum.js';

@Schema({ _id: false })
export class ApprovalStep {
  @Prop({ type: Number, required: true })
  level!: number;

  @Prop({
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Employee',
    default: null,
  })
  approverId!: mongoose.Types.ObjectId | null;

  @Prop({ required: true })
  approverName!: string;

  @Prop({ default: '' })
  approverPosition!: string;

  @Prop({ type: String, enum: LeaveStatus, default: LeaveStatus.PENDING })
  status!: LeaveStatus;

  @Prop({ type: Date, default: null })
  decidedAt!: Date | null;

  @Prop({ type: String, default: null })
  note!: string | null;

  @Prop({ type: Boolean, default: false })
  auto!: boolean;
}

export const ApprovalStepSchema = SchemaFactory.createForClass(ApprovalStep);
