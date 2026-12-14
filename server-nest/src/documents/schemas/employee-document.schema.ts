import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import mongoose, { type HydratedDocument } from 'mongoose';
import { DocumentType } from '../../common/enums/document-type.enum.js';

export type EmployeeDocumentDocument = HydratedDocument<EmployeeDocument>;

@Schema({ timestamps: true })
export class EmployeeDocument {
  @Prop({
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Employee',
    required: true,
  })
  employeeId!: mongoose.Types.ObjectId;

  @Prop({ type: String, enum: DocumentType, required: true })
  type!: DocumentType;

  @Prop({ type: String, default: '' })
  title!: string;

  /** The name the file was uploaded with, shown to people. */
  @Prop({ required: true })
  originalName!: string;

  /** The generated name on disk; never derived from what was uploaded. */
  @Prop({ required: true, unique: true })
  storedName!: string;

  @Prop({ required: true })
  mimeType!: string;

  @Prop({ type: Number, required: true })
  sizeBytes!: number;

  @Prop({
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  })
  uploadedById!: mongoose.Types.ObjectId;

  createdAt!: Date;
}

export const EmployeeDocumentSchema =
  SchemaFactory.createForClass(EmployeeDocument);
EmployeeDocumentSchema.index({ employeeId: 1, createdAt: -1 });
