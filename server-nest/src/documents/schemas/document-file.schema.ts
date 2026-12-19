import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

/**
 * The bytes of one employee document, under the stored name its record
 * carries. A file is capped at 10 MB, well inside a single BSON document, so
 * one record per file is enough and nothing has to be split into chunks.
 */
@Schema({ collection: 'document_files', versionKey: false })
export class DocumentFile {
  @Prop({ type: String, required: true, unique: true })
  name: string;

  @Prop({ type: Buffer, required: true })
  data: Buffer;
}

export const DocumentFileSchema = SchemaFactory.createForClass(DocumentFile);
