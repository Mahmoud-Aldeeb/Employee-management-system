import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../auth/decorators/current-user.decorator.js';
import { Roles } from '../../auth/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../auth/guards/roles.guard.js';
import type { JwtPayload } from '../../auth/strategies/jwt.strategy.js';
import { Role } from '../../common/enums/role.enum.js';
import { PageQueryDto } from '../../common/pagination/page-query.dto.js';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe.js';
import { AttendanceCorrectionsService } from './attendance-corrections.service.js';
import { CreateCorrectionDto } from './dto/create-correction.dto.js';
import { DecideCorrectionDto } from './dto/decide-correction.dto.js';
import { ListCorrectionsQueryDto } from './dto/list-corrections-query.dto.js';

@ApiTags('Attendance corrections')
@ApiCookieAuth()
@Controller('attendance/corrections')
@UseGuards(JwtAuthGuard, RolesGuard)
export class AttendanceCorrectionsController {
  constructor(private readonly corrections: AttendanceCorrectionsService) {}

  @Post()
  @Roles(Role.EMPLOYEE)
  @ApiOperation({
    summary:
      'Ask to correct a day of attendance; the direct manager decides (employee)',
  })
  create(@CurrentUser() user: JwtPayload, @Body() dto: CreateCorrectionDto) {
    return this.corrections.create(user.id, dto);
  }

  @Get()
  @Roles(Role.EMPLOYEE)
  @ApiOperation({ summary: 'Own correction requests (employee)' })
  mine(@CurrentUser() user: JwtPayload, @Query() query: PageQueryDto) {
    return this.corrections.listMine(user.id, query);
  }

  @Get('approvals')
  @Roles(Role.EMPLOYEE)
  @ApiOperation({
    summary:
      'Correction requests waiting for the signed-in manager and the ones they decided (employee)',
  })
  approvals(@CurrentUser() user: JwtPayload, @Query() query: PageQueryDto) {
    return this.corrections.listApprovals(user, query);
  }

  @Get('all')
  @Roles(Role.ADMIN)
  @ApiOperation({
    summary: 'Every correction request with its approvals, read only (admin)',
  })
  all(
    @CurrentUser() user: JwtPayload,
    @Query() query: ListCorrectionsQueryDto,
  ) {
    return this.corrections.listAll(query);
  }

  @Patch(':id')
  @ApiOperation({
    summary:
      'Approve or reject a correction: the manager it waits for, or an admin deciding on their behalf (employee or admin)',
  })
  decide(
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: DecideCorrectionDto,
    @CurrentUser() actor: JwtPayload,
  ) {
    return this.corrections.decide(id, dto, actor);
  }
}
