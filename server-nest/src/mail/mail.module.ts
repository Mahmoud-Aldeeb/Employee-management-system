import { Module } from '@nestjs/common';
import { HeartbeatsModule } from '../system-status/heartbeats.module.js';
import { MailService } from './mail.service.js';

@Module({
  imports: [HeartbeatsModule],
  providers: [MailService],
  exports: [MailService],
})
export class MailModule {}
