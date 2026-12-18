import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import mongoose, { type HydratedDocument } from 'mongoose';
import { AttendanceStatus } from '../../common/enums/attendance-status.enum.js';
import { CorrectionType } from '../../common/enums/correction-type.enum.js';
import { DayType } from '../../common/enums/day-type.enum.js';
import { LeaveStatus } from '../../common/enums/leave-status.enum.js';
import {
  ApprovalStep,
  ApprovalStepSchema,
} from '../../leave/schemas/approval-step.schema.js';

/** A file the employee attached to back a correction up. */
@Schema({ _id: false })
export class CorrectionEvidence {
  @Prop({ required: true })
  storedName!: string;

  @Prop({ required: true })
  originalName!: string;

  @Prop({ required: true })
  mimeType!: string;

  @Prop({ type: Number, required: true })
  sizeBytes!: number;
}

export const CorrectionEvidenceSchema =
  SchemaFactory.createForClass(CorrectionEvidence);

export type AttendanceCorrectionDocument =
  HydratedDocument<AttendanceCorrection>;

@Schema({ _id: false })
export class AttendanceSnapshot {
  @Prop({ type: Date, default: null })
  checkIn!: Date | null;

  @Prop({ type: Date, default: null })
  checkOut!: Date | null;

  @Prop({ type: String, enum: AttendanceStatus, required: true })
  status!: AttendanceStatus;

  @Prop({ type: Number, default: null })
  workingHours!: number | null;

  @Prop({
    type: String,
    enum: [...Object.values(DayType), null],
    default: null,
  })
  dayType!: DayType | null;

  @Prop({ type: Boolean, default: false })
  autoClosed!: boolean;
}

export const AttendanceSnapshotSchema =
  SchemaFactory.createForClass(AttendanceSnapshot);

@Schema({ timestamps: true })
export class AttendanceCorrection {
  @Prop({
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Employee',
    required: true,
  })
  employeeId!: mongoose.Types.ObjectId;

  @Prop({ type: Date, required: true })
  date!: Date;

  @Prop({ type: String, enum: CorrectionType, required: true })
  type!: CorrectionType;

  @Prop({ required: true })
  reason!: string;

  @Prop({ type: String, default: null })
  evidenceUrl!: string | null;

  /** The picture or PDF the employee attached, if they attached one. */
  @Prop({ type: CorrectionEvidenceSchema, default: null })
  evidenceFile!: CorrectionEvidence | null;

  @Prop({ type: Date, default: null })
  proposedCheckIn!: Date | null;

  @Prop({ type: Date, default: null })
  proposedCheckOut!: Date | null;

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

  @Prop({ type: AttendanceSnapshotSchema, default: null })
  previous!: AttendanceSnapshot | null;

  @Prop({ type: AttendanceSnapshotSchema, default: null })
  applied!: AttendanceSnapshot | null;

  createdAt!: Date;
}

export const AttendanceCorrectionSchema =
  SchemaFactory.createForClass(AttendanceCorrection);
AttendanceCorrectionSchema.index({ currentApproverId: 1, status: 1 });
AttendanceCorrectionSchema.index({ 'approvals.approverId': 1 });
AttendanceCorrectionSchema.index({ employeeId: 1, createdAt: -1 });
AttendanceCorrectionSchema.index({ createdAt: -1, _id: -1 });
AttendanceCorrectionSchema.index(
  { employeeId: 1, date: 1 },
  { unique: true, partialFilterExpression: { status: LeaveStatus.PENDING } },
);
