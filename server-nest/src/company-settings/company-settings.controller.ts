import { Body, Controller, Get, Put, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { RequirePermissions } from '../auth/decorators/permissions.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { PermissionsGuard } from '../auth/guards/permissions.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import type { JwtPayload } from '../auth/strategies/jwt.strategy.js';
import { AdminPermission } from '../common/enums/admin-permission.enum.js';
import { Role } from '../common/enums/role.enum.js';
import { CompanySettingsService } from './company-settings.service.js';
import { UpdateCompanySettingsDto } from './dto/update-company-settings.dto.js';

@ApiTags('Company settings')
@ApiCookieAuth()
@Controller('company-settings')
@UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
export class CompanySettingsController {
  constructor(private readonly settings: CompanySettingsService) {}

  @Get()
  @ApiOperation({
    summary:
      'The company name, workday hours, weekend days and departments (any signed-in account)',
  })
  read(@CurrentUser() user: JwtPayload) {
    return this.settings.forEmail(user.email);
  }

  @Put()
  @Roles(Role.ADMIN)
  @RequirePermissions(AdminPermission.EDIT_SETTINGS)
  @ApiOperation({
    summary:
      'Replace the company settings (admin with the edit settings permission)',
  })
  update(
    @Body() dto: UpdateCompanySettingsDto,
    @CurrentUser() actor: JwtPayload,
  ) {
    return this.settings.update(dto, actor);
  }
}
