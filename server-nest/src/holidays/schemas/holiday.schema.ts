import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type { HydratedDocument } from 'mongoose';

export type HolidayDocument = HydratedDocument<Holiday>;

/** A public holiday of the company: one day, optionally repeated every year. */
@Schema({ timestamps: true })
export class Holiday {
  @Prop({ required: true, trim: true })
  name!: string;

  /** The day itself, kept at UTC midnight so a timezone cannot move it. */
  @Prop({ type: Date, required: true })
  date!: Date;

  @Prop({ default: false })
  repeatsYearly!: boolean;

  @Prop({ default: false })
  isDemo!: boolean;

  createdAt!: Date;
  updatedAt!: Date;
}

export const HolidaySchema = SchemaFactory.createForClass(Holiday);
HolidaySchema.index({ isDemo: 1, date: 1 }, { unique: true });
