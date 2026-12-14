import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  Post,
  Query,
  StreamableFile,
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
import { SearchablePageQueryDto } from '../common/pagination/page-query.dto.js';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe.js';
import { CreatePayslipDto } from './dto/create-payslip.dto.js';
import { buildPayslipsSheet, payslipsFileName } from './payslips-sheet.js';
import { PayslipsService } from './payslips.service.js';

@ApiTags('Payslips')
@ApiCookieAuth()
@Controller('payslips')
@UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
export class PayslipsController {
  constructor(private readonly payslips: PayslipsService) {}

  @Get()
  @ApiOperation({
    summary:
      'A page of payslips, newest first: own payslips for employees, every payslip for admins (searchable by employee name)',
  })
  findAll(
    @CurrentUser() user: JwtPayload,
    @Query() query: SearchablePageQueryDto,
  ) {
    return this.payslips.findAll(user, query);
  }

  @Get('export')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({
    summary:
      'The payslip list as one Excel sheet: a header row and a row per payslip, under the same scope and search as the list',
  })
  async export(
    @Query() query: SearchablePageQueryDto,
    @CurrentUser() user: JwtPayload,
  ) {
    const rows = await this.payslips.exportRows(user, query);
    const sheet = buildPayslipsSheet(rows);

    return new StreamableFile(sheet, {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      disposition: `attachment; filename="${payslipsFileName()}"`,
      length: sheet.length,
    });
  }

  @Get(':id')
  @ApiOperation({ summary: 'One payslip (owner or admin only)' })
  findOne(
    @Param('id', ParseObjectIdPipe) id: string,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.payslips.findOne(id, user);
  }

  @Get(':id/pdf')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({
    summary: 'The payslip as a generated PDF, for the owner or an admin',
  })
  async pdf(
    @Param('id', ParseObjectIdPipe) id: string,
    @CurrentUser() user: JwtPayload,
  ) {
    const { buffer, filename } = await this.payslips.pdf(id, user);

    return new StreamableFile(buffer, {
      type: 'application/pdf',
      disposition: `attachment; filename="${filename}"`,
      length: buffer.length,
    });
  }

  @Post()
  @Roles(Role.ADMIN)
  @RequirePermissions(AdminPermission.RUN_PAYROLL)
  @ApiOperation({
    summary:
      'Generate a monthly payslip; amounts default to the current salary (admin with the run payroll permission)',
  })
  create(@Body() dto: CreatePayslipDto, @CurrentUser() actor: JwtPayload) {
    return this.payslips.create(dto, actor);
  }
}
