import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import mongoose, { type HydratedDocument } from 'mongoose';
import type { ImportRow } from '../import-rules.js';

export type ImportBatchDocument = HydratedDocument<ImportBatch>;

export enum ImportBatchStatus {
  /** Parsed and checked, waiting for the admin's second click. */
  PREVIEWED = 'PREVIEWED',
  /** One commit is running; a second click finds this and waits. */
  COMMITTING = 'COMMITTING',
  COMMITTED = 'COMMITTED',
  /** Rows stopped passing at commit time, so nothing was written. */
  REFUSED = 'REFUSED',
  FAILED = 'FAILED',
}

/**
 * One upload, as the admin saw it. The rows are what the commit writes, so the
 * import is exactly the preview the admin confirmed, never a re-read of a file
 * that may have changed on disk.
 */
@Schema({ timestamps: true })
export class ImportBatch {
  @Prop({
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true,
  })
  actorId!: mongoose.Types.ObjectId;

  @Prop({ required: true })
  fileName!: string;

  @Prop({ type: [mongoose.Schema.Types.Mixed], default: [] })
  rows!: ImportRow[];

  @Prop({
    type: String,
    enum: ImportBatchStatus,
    default: ImportBatchStatus.PREVIEWED,
  })
  status!: ImportBatchStatus;

  @Prop({ default: true })
  sendInvitations!: boolean;

  @Prop({ default: 0 })
  createdCount!: number;

  @Prop({ type: [String], default: [] })
  createdEmployeeIds!: string[];
}

export const ImportBatchSchema = SchemaFactory.createForClass(ImportBatch);
