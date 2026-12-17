import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import type { Connection, Model } from 'mongoose';
import type { JwtPayload } from '../auth/strategies/jwt.strategy.js';
import { LeaveStatus } from '../common/enums/leave-status.enum.js';
import {
  createdAtOf,
  cursorClause,
  pageSort,
  slicePage,
} from '../common/pagination/cursor.js';
import { allOf } from '../common/pagination/mongo-filter.js';
import { Role } from '../common/enums/role.enum.js';
import { cairoDay } from '../common/utils/cairo-time.js';
import { waitingLongerThan } from '../common/utils/waiting.js';
import { withTransaction } from '../common/utils/with-transaction.js';
import { fullName } from '../employees/employee-name.js';
import { EmployeesService } from '../employees/employees.service.js';
import type { Employee } from '../employees/schemas/employee.schema.js';
import { InngestService } from '../inngest/inngest.service.js';
import { leaveRequestedContent } from '../notifications/notification-content.js';
import { NotificationPublisher } from '../notifications/notification-publisher.service.js';
import { openApprovals } from './approval-flow.js';
import { CreateLeaveDto } from './dto/create-leave.dto.js';
import { ListLeavesQueryDto } from './dto/list-leaves-query.dto.js';
import { LeaveBalanceService } from './leave-balance.service.js';
import { formatLeavePeriod } from './leave-period.js';
import {
  canRequestCancellation,
  canWithdraw,
  cancellationView,
} from './leave-view.js';
import { startOfUtcDay } from './policy/leave-calendar.js';
import { LeaveApplication } from './schemas/leave-application.schema.js';

type PopulatedEmployee = Employee & { _id: unknown };

@Injectable()
export class LeaveService {
  private readonly logger = new Logger(LeaveService.name);

  constructor(
    @InjectModel(LeaveApplication.name)
    private readonly leaveModel: Model<LeaveApplication>,
    @InjectConnection() private readonly connection: Connection,
    private readonly employees: EmployeesService,
    private readonly balances: LeaveBalanceService,
    private readonly inngest: InngestService,
    private readonly notifications: NotificationPublisher,
  ) {}

  async create(userId: string, dto: CreateLeaveDto) {
    const employee = await this.employees.findByUserId(userId);
    if (!employee) throw new NotFoundException('Employee not found');
    if (employee.isDeleted) {
      throw new ForbiddenException(
        'Your account is deactivated, You cannot apply for leave.',
      );
    }

    const startDate = startOfUtcDay(new Date(dto.startDate));
    const endDate = startOfUtcDay(new Date(dto.endDate));
    const today = cairoDay();

    if (startDate <= today || endDate <= today) {
      throw new BadRequestException('Leave dates must be in the future');
    }
    if (endDate < startDate) {
      throw new BadRequestException('End date cannot be before start date');
    }

    await this.balances.assertCanBook(employee, {
      type: dto.type,
      startDate,
      endDate,
    });

    const approvers = await this.employees.findApprovers(employee);
    if (employee.managerId && approvers.length === 0) {
      throw new BadRequestException(
        'Your manager is not available right now. Ask an admin to update your reporting line.',
      );
    }
    const flow = openApprovals(approvers);

    const leave = await withTransaction(this.connection, async (session) => {
      const [created] = await this.leaveModel.create(
        [
          {
            employeeId: employee._id,
            type: dto.type,
            startDate,
            endDate,
            reason: dto.reason,
            status: flow.status,
            approvals: flow.steps,
            currentApproverId: flow.currentApproverId,
          },
        ],
        { session },
      );

      const content = leaveRequestedContent({
        employeeName: fullName(employee),
        leaveType: dto.type,
        period: formatLeavePeriod(startDate, endDate),
      });
      if (flow.currentApproverId) {
        await this.notifications.notify([approvers[0].userId], content, session);
      } else {
        // Nobody sits above the employee, so the request waits for an admin.
        await this.notifications.notifyAdmins(content, session);
      }

      return created;
    });

    if (flow.status === LeaveStatus.PENDING) {
      try {
        await this.inngest.send('leave/pending', {
          leaveApplicationId: String(leave._id),
        });
      } catch (error) {
        this.logger.warn(`Failed to schedule leave reminder: ${String(error)}`);
      }
    }

    return { success: true, data: leave };
  }

  async findAll(user: JwtPayload, query: ListLeavesQueryDto) {
    const waiting =
      user.role === Role.ADMIN ? waitingLongerThan(query.waitingDays) : undefined;
    const status =
      waiting ?? (query.status ? { status: query.status } : null);
    const policy = await this.balances.policy();

    if (user.role === Role.ADMIN) {
      const term = query.search?.trim();
      const matches = term ? await this.employees.findIdsByName(term) : null;
      const scope = allOf(
        status,
        { employeeId: { $in: await this.employees.allIds() } },
        matches ? { employeeId: { $in: matches } } : null,
      );

      const [found, total] = await Promise.all([
        this.leaveModel
          .find(allOf(scope, cursorClause('createdAt', query.cursor)))
          .populate<{ employeeId: PopulatedEmployee | null }>('employeeId')
          .sort(pageSort('createdAt'))
          .limit(query.limit + 1)
          .lean()
          .exec(),
        query.cursor
          ? Promise.resolve(undefined)
          : this.leaveModel.countDocuments(scope).exec(),
      ]);
      const { rows, nextCursor } = slicePage(found, query.limit, createdAtOf);

      const today = cairoDay();
      const data = rows.map((leave) => ({
        ...leave,
        id: String(leave._id),
        employee: leave.employeeId,
        employeeId: leave.employeeId ? String(leave.employeeId._id) : undefined,
        days: this.balances.workingDays(leave, policy),
        cancellation: cancellationView(leave),
        canDecideCancellation:
          leave.cancellation?.status === LeaveStatus.PENDING,
        canWithdraw: canWithdraw(leave, user.employeeId),
        canRequestCancellation: canRequestCancellation(
          leave,
          user.employeeId,
          today,
        ),
      }));
      return { data, nextCursor, ...(total === undefined ? {} : { total }) };
    }

    const employee = await this.employees.findByUserId(user.id);
    if (!employee) throw new NotFoundException('Employee not found');

    const scope = allOf({ employeeId: employee._id }, status);
    const [found, total] = await Promise.all([
      this.leaveModel
        .find(allOf(scope, cursorClause('createdAt', query.cursor)))
        .sort(pageSort('createdAt'))
        .limit(query.limit + 1)
        .lean()
        .exec(),
      query.cursor
        ? Promise.resolve(undefined)
        : this.leaveModel.countDocuments(scope).exec(),
    ]);
    const { rows, nextCursor } = slicePage(found, query.limit, createdAtOf);

    const today = cairoDay();
    const ownId = String(employee._id);

    return {
      data: rows.map((leave) => ({
        ...leave,
        id: String(leave._id),
        days: this.balances.workingDays(leave, policy),
        cancellation: cancellationView(leave),
        canWithdraw: canWithdraw(leave, ownId),
        canRequestCancellation: canRequestCancellation(leave, ownId, today),
        canDecideCancellation: false,
      })),
      nextCursor,
      ...(total === undefined ? {} : { total }),
      employee: { ...employee.toObject(), id: String(employee._id) },
    };
  }

  async previewApprovers(userId: string) {
    const employee = await this.employees.findByUserId(userId);
    if (!employee) throw new NotFoundException('Employee not found');

    const approvers = await this.employees.findApprovers(employee);

    return {
      data: approvers.map(({ name, position }) => ({ name, position })),
      needsAdmin: approvers.length === 0 && !employee.managerId,
    };
  }

  async getBalance(userId: string, year?: number) {
    const employee = await this.employees.findByUserId(userId);
    if (!employee) throw new NotFoundException('Employee not found');

    return this.balances.getBalance(employee, year);
  }
}
