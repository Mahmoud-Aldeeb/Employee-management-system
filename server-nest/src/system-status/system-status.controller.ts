import { Controller, Get, Post, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { OwnerAdminGuard } from '../auth/guards/owner-admin.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import type { JwtPayload } from '../auth/strategies/jwt.strategy.js';
import { SystemStatusService } from './system-status.service.js';

@ApiTags('System status')
@ApiCookieAuth()
@Controller('system-status')
@UseGuards(JwtAuthGuard, RolesGuard, OwnerAdminGuard)
export class SystemStatusController {
  constructor(private readonly status: SystemStatusService) {}

  @Get()
  @ApiOperation({
    summary:
      'Whether email, the scheduled jobs, the database and document storage are working (owner admin)',
  })
  report() {
    return this.status.report();
  }

  @Post('test-email')
  @ApiOperation({
    summary: 'Send one test email to the owner and report what happened',
  })
  testEmail(@CurrentUser() user: JwtPayload) {
    return this.status.sendTestEmail(user.email);
  }
}
