import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

/**
 * The last time one piece of machinery ran, and how it ended. The scheduled
 * jobs and the mail service write it, so the status panel can say what happened
 * without asking Inngest or the mail provider.
 */
@Schema({ timestamps: true })
export class SystemHeartbeat {
  /** `absence-marking-cron`, `mail`, and so on. */
  @Prop({ required: true, unique: true })
  key!: string;

  @Prop({ type: Date, required: true })
  ranAt!: Date;

  @Prop({ type: String, enum: ['ok', 'failed', 'skipped'], default: 'ok' })
  outcome!: 'ok' | 'failed' | 'skipped';

  /** A short sentence for the owner, never a secret. */
  @Prop({ default: '' })
  detail!: string;
}

export const SystemHeartbeatSchema =
  SchemaFactory.createForClass(SystemHeartbeat);
