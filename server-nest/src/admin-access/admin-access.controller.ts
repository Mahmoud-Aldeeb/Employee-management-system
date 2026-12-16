import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import type { JwtPayload } from '../auth/strategies/jwt.strategy.js';
import { Role } from '../common/enums/role.enum.js';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe.js';
import { AdminAccessService } from './admin-access.service.js';
import { GrantAdminAccessDto } from './dto/grant-admin-access.dto.js';
import { LinkAdminEmployeeDto } from './dto/link-admin-employee.dto.js';
import { UpdateAdminPermissionsDto } from './dto/update-admin-permissions.dto.js';

@ApiTags('Admin access')
@ApiCookieAuth()
@Controller('admin-access')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
export class AdminAccessController {
  constructor(private readonly access: AdminAccessService) {}

  @Get('admins')
  @ApiOperation({
    summary:
      'Every admin account with its permissions and linked employee record (owner admin)',
  })
  list(@CurrentUser() actor: JwtPayload) {
    return this.access.list(actor);
  }

  @Post('admins')
  @ApiOperation({
    summary:
      'Give an existing employee admin access with the chosen permissions (owner admin)',
  })
  grant(@Body() dto: GrantAdminAccessDto, @CurrentUser() actor: JwtPayload) {
    return this.access.grant(dto, actor);
  }

  @Patch('admins/:id/permissions')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Replace the permissions of an admin account (owner admin)',
  })
  updatePermissions(
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: UpdateAdminPermissionsDto,
    @CurrentUser() actor: JwtPayload,
  ) {
    return this.access.updatePermissions(id, dto, actor);
  }

  @Delete('admins/:id')
  @HttpCode(200)
  @ApiOperation({
    summary:
      'Take admin access away and keep the account as a normal employee account with the same password and data (owner admin)',
  })
  revoke(
    @Param('id', ParseObjectIdPipe) id: string,
    @CurrentUser() actor: JwtPayload,
  ) {
    return this.access.revoke(id, actor);
  }

  @Post('admins/:id/employee')
  @HttpCode(200)
  @ApiOperation({
    summary:
      'Link an admin account to an existing employee record, or remove the link (owner admin)',
  })
  linkEmployee(
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: LinkAdminEmployeeDto,
    @CurrentUser() actor: JwtPayload,
  ) {
    return this.access.linkEmployee(id, dto, actor);
  }
}
