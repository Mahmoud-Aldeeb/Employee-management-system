import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import type { JwtPayload } from '../auth/strategies/jwt.strategy.js';
import { Role } from '../common/enums/role.enum.js';
import { PageQueryDto } from '../common/pagination/page-query.dto.js';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe.js';
import { cairoDay } from '../common/utils/cairo-time.js';
import { CreateLeaveDto } from './dto/create-leave.dto.js';
import { SetLeaveAllowanceDto } from './dto/set-leave-allowance.dto.js';
import { LeaveBalanceQueryDto } from './dto/leave-balance-query.dto.js';
import { ListLeavesQueryDto } from './dto/list-leaves-query.dto.js';
import { DecideLeaveDto } from './dto/decide-leave.dto.js';
import { RequestCancellationDto } from './dto/request-cancellation.dto.js';
import { LeaveApprovalsService } from './leave-approvals.service.js';
import { LeaveBalanceService } from './leave-balance.service.js';
import { LeaveCancellationsService } from './leave-cancellations.service.js';
import { LeaveService } from './leave.service.js';

@ApiTags('Leave')
@ApiCookieAuth()
@Controller('leave')
@UseGuards(JwtAuthGuard, RolesGuard)
export class LeaveController {
  constructor(
    private readonly leave: LeaveService,
    private readonly approvals: LeaveApprovalsService,
    private readonly cancellations: LeaveCancellationsService,
    private readonly balances: LeaveBalanceService,
  ) {}

  @Post()
  @ApiOperation({
    summary:
      'Request a leave; the Egyptian leave policy is enforced (employee)',
  })
  create(@CurrentUser() user: JwtPayload, @Body() dto: CreateLeaveDto) {
    return this.leave.create(user.id, dto);
  }

  @Get()
  @ApiOperation({
    summary:
      'Own leaves for employees, every leave for admins (read only), with working days and approvals',
  })
  findAll(@CurrentUser() user: JwtPayload, @Query() query: ListLeavesQueryDto) {
    return this.leave.findAll(user, query);
  }

  @Get('balance')
  @ApiOperation({
    summary: 'Leave balance of the signed-in employee for a year (employee)',
  })
  balance(
    @CurrentUser() user: JwtPayload,
    @Query() query: LeaveBalanceQueryDto,
  ) {
    return this.leave.getBalance(user.id, query.year);
  }

  @Get('allowances/:employeeId')
  @Roles(Role.ADMIN)
  @ApiOperation({
    summary:
      "One employee's leave balance, with the allowance fixed on it, if any (admin)",
  })
  allowanceOf(
    @Param('employeeId', ParseObjectIdPipe) employeeId: string,
    @Query() query: LeaveBalanceQueryDto,
  ) {
    return this.balances.balanceOfEmployee(employeeId, query.year);
  }

  @Put('allowances/:employeeId')
  @Roles(Role.ADMIN)
  @ApiOperation({
    summary:
      "Fix one employee's leave allowance for a year, replacing the computed number (admin)",
  })
  setAllowance(
    @Param('employeeId', ParseObjectIdPipe) employeeId: string,
    @Query() query: LeaveBalanceQueryDto,
    @Body() dto: SetLeaveAllowanceDto,
    @CurrentUser() actor: JwtPayload,
  ) {
    return this.balances.setAllowance(
      employeeId,
      query.year ?? cairoDay().getUTCFullYear(),
      dto,
      actor,
    );
  }

  @Delete('allowances/:employeeId')
  @Roles(Role.ADMIN)
  @ApiOperation({
    summary:
      'Drop the allowance fixed on an employee so the computed number applies again (admin)',
  })
  clearAllowance(
    @Param('employeeId', ParseObjectIdPipe) employeeId: string,
    @Query() query: LeaveBalanceQueryDto,
    @CurrentUser() actor: JwtPayload,
  ) {
    return this.balances.clearAllowance(
      employeeId,
      query.year ?? cairoDay().getUTCFullYear(),
      actor,
    );
  }

  @Get('approvers')
  @Roles(Role.EMPLOYEE)
  @ApiOperation({
    summary:
      'Managers a new request of the signed-in employee would go to, in order (employee)',
  })
  approvers(@CurrentUser() user: JwtPayload) {
    return this.leave.previewApprovers(user.id);
  }

  @Get('approvals')
  @Roles(Role.EMPLOYEE)
  @ApiOperation({
    summary:
      'Requests waiting for the signed-in manager and the ones they decided (employee)',
  })
  listApprovals(
    @CurrentUser() user: JwtPayload,
    @Query() query: PageQueryDto,
  ) {
    return this.approvals.list(user, query);
  }

  @Post(':id/withdraw')
  @ApiOperation({
    summary:
      'Take back a leave request that is still waiting for approval (employee)',
  })
  withdraw(
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: RequestCancellationDto,
    @CurrentUser() actor: JwtPayload,
  ) {
    return this.cancellations.withdraw(id, dto, actor);
  }

  @Post(':id/cancellation')
  @ApiOperation({
    summary:
      'Ask for an approved leave to be cancelled; the managers who approve leave decide (employee)',
  })
  requestCancellation(
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: RequestCancellationDto,
    @CurrentUser() actor: JwtPayload,
  ) {
    return this.cancellations.request(id, dto, actor);
  }

  @Patch(':id/cancellation')
  @ApiOperation({
    summary:
      'Approve or reject a leave cancellation: the manager it waits for, or an admin (employee or admin)',
  })
  decideCancellation(
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: DecideLeaveDto,
    @CurrentUser() actor: JwtPayload,
  ) {
    return this.cancellations.decide(id, dto, actor);
  }

  @Patch(':id')
  @ApiOperation({
    summary:
      'Approve or reject a request: the manager it waits for, or an admin deciding on their behalf (employee or admin)',
  })
  decide(
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: DecideLeaveDto,
    @CurrentUser() actor: JwtPayload,
  ) {
    return this.approvals.decide(id, dto, actor);
  }
}
