import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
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
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe.js';
import { CreateHolidayDto } from './dto/create-holiday.dto.js';
import { UpdateHolidayDto } from './dto/update-holiday.dto.js';
import { HolidaysService } from './holidays.service.js';

@ApiTags('Holidays')
@ApiCookieAuth()
@Controller('holidays')
@UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
export class HolidaysController {
  constructor(private readonly holidays: HolidaysService) {}

  @Get()
  @ApiOperation({
    summary:
      'The public holidays of the company, oldest day first (any signed-in account)',
  })
  list(@CurrentUser() user: JwtPayload) {
    return this.holidays.list(user);
  }

  @Post()
  @Roles(Role.ADMIN)
  @RequirePermissions(AdminPermission.EDIT_SETTINGS)
  @ApiOperation({
    summary: 'Add a public holiday (admin with the edit settings permission)',
  })
  create(@Body() dto: CreateHolidayDto, @CurrentUser() actor: JwtPayload) {
    return this.holidays.create(dto, actor);
  }

  @Put(':id')
  @Roles(Role.ADMIN)
  @RequirePermissions(AdminPermission.EDIT_SETTINGS)
  @ApiOperation({
    summary:
      'Change a public holiday (admin with the edit settings permission)',
  })
  update(
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: UpdateHolidayDto,
    @CurrentUser() actor: JwtPayload,
  ) {
    return this.holidays.update(id, dto, actor);
  }

  @Delete(':id')
  @Roles(Role.ADMIN)
  @RequirePermissions(AdminPermission.EDIT_SETTINGS)
  @ApiOperation({
    summary:
      'Remove a public holiday (admin with the edit settings permission)',
  })
  remove(
    @Param('id', ParseObjectIdPipe) id: string,
    @CurrentUser() actor: JwtPayload,
  ) {
    return this.holidays.remove(id, actor);
  }
}
