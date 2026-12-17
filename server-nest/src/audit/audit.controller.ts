import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { OwnerAdminGuard } from '../auth/guards/owner-admin.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Role } from '../common/enums/role.enum.js';
import { AuditService, type AuditLogPage } from './audit.service.js';
import { ListAuditLogsQueryDto } from './dto/list-audit-logs-query.dto.js';

@ApiTags('Audit log')
@ApiCookieAuth()
@Controller('audit-logs')
@UseGuards(JwtAuthGuard, RolesGuard, OwnerAdminGuard)
@Roles(Role.ADMIN)
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  @Get()
  @ApiOperation({
    summary:
      'List admin activity, newest first (owner admin: the only account that sees it)',
  })
  list(@Query() query: ListAuditLogsQueryDto): Promise<AuditLogPage> {
    return this.audit.list(query);
  }
}
