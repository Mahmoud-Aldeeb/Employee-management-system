import {
  Controller,
  Get,
  Header,
  Post,
  Body,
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
import { PayrollQueryDto } from './dto/payroll-query.dto.js';
import { RunPayrollDto } from './dto/run-payroll.dto.js';
import { buildPayrollSheet, payrollFileName } from './payroll-sheet.js';
import { PayrollService } from './payroll.service.js';

@ApiTags('Payroll')
@ApiCookieAuth()
@Controller('payroll')
@UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
export class PayrollController {
  constructor(private readonly payroll: PayrollService) {}

  @Get('preview')
  @Roles(Role.ADMIN)
  @RequirePermissions(AdminPermission.VIEW_SALARIES)
  @ApiOperation({
    summary:
      "What a month's run would pay every employee, with the reasons for each deduction (admin with the view salaries permission)",
  })
  preview(
    @Query() query: PayrollQueryDto,
    @CurrentUser() actor: JwtPayload,
  ) {
    return this.payroll.preview(query, actor);
  }

  @Get('export')
  @Roles(Role.ADMIN)
  @RequirePermissions(AdminPermission.VIEW_SALARIES)
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({
    summary:
      'The month as one Excel sheet: a row per employee and a total row (admin with the view salaries permission)',
  })
  async export(
    @Query() query: PayrollQueryDto,
    @CurrentUser() actor: JwtPayload,
  ) {
    const { month, year, companyName, rules, lines, totals } =
      await this.payroll.preview(query, actor);
    const period = { month, year };
    const sheet = buildPayrollSheet({
      period,
      companyName,
      currency: rules.currency,
      lines,
      totals,
    });

    return new StreamableFile(sheet, {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      disposition: `attachment; filename="${payrollFileName(period)}"`,
      length: sheet.length,
    });
  }

  @Post('run')
  @Roles(Role.ADMIN)
  @RequirePermissions(
    AdminPermission.RUN_PAYROLL,
    AdminPermission.VIEW_SALARIES,
  )
  @ApiOperation({
    summary:
      'Create the payslips of a month for everyone eligible, leaving payslips that already exist alone (admin with the run payroll and view salaries permissions)',
  })
  run(@Body() dto: RunPayrollDto, @CurrentUser() actor: JwtPayload) {
    return this.payroll.run(dto, actor);
  }
}
