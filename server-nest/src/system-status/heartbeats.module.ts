import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { HeartbeatsService } from './heartbeats.service.js';
import {
  SystemHeartbeat,
  SystemHeartbeatSchema,
} from './schemas/system-heartbeat.schema.js';

/** Shared by the scheduled jobs, the mail service and the status panel. */
@Module({
  imports: [
    MongooseModule.forFeature([
      { name: SystemHeartbeat.name, schema: SystemHeartbeatSchema },
    ]),
  ],
  providers: [HeartbeatsService],
  exports: [HeartbeatsService],
})
export class HeartbeatsModule {}
