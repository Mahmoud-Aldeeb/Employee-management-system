import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import type { Connection, Model, Types } from 'mongoose';
import type { JwtPayload } from '../auth/strategies/jwt.strategy.js';
import { LeaveStatus } from '../common/enums/leave-status.enum.js';
import {
  createdAtOf,
  cursorClause,
  pageSort,
  slicePage,
} from '../common/pagination/cursor.js';
import { allOf } from '../common/pagination/mongo-filter.js';
import type { PageQueryDto } from '../common/pagination/page-query.dto.js';
import { withTransaction } from '../common/utils/with-transaction.js';
import { isDeactivated } from '../employees/deactivation-rules.js';
import { fullName } from '../employees/employee-name.js';
import { EmployeesService } from '../employees/employees.service.js';
import {
  leaveDecisionContent,
  leaveRequestedContent,
} from '../notifications/notification-content.js';
import { NotificationPublisher } from '../notifications/notification-publisher.service.js';
import { decideApproval, type ApprovalStepData } from './approval-flow.js';
import type { DecideLeaveDto } from './dto/decide-leave.dto.js';
import { LeaveBalanceService } from './leave-balance.service.js';
import { cancellationView } from './leave-view.js';
import { formatLeavePeriod } from './leave-period.js';
import type { ApprovalStep } from './schemas/approval-step.schema.js';
import { LeaveApplication } from './schemas/leave-application.schema.js';

interface RequesterRef {
  _id: Types.ObjectId;
  firstName: string;
  lastName: string;
  department?: string;
  position: string;
}

function toStepData(step: ApprovalStep): ApprovalStepData {
  return {
    level: step.level,
    approverId: step.approverId ? String(step.approverId) : null,
    approverName: step.approverName,
    approverPosition: step.approverPosition,
    status: step.status,
    decidedAt: step.decidedAt,
    note: step.note,
    auto: step.auto,
  };
}

@Injectable()
export class LeaveApprovalsService {
  constructor(
    @InjectModel(LeaveApplication.name)
    private readonly leaveModel: Model<LeaveApplication>,
    @InjectConnection() private readonly connection: Connection,
    private readonly employees: EmployeesService,
    private readonly balances: LeaveBalanceService,
    private readonly notifications: NotificationPublisher,
  ) {}

  async decide(id: string, dto: DecideLeaveDto, actor: JwtPayload) {
    const approver = await this.employees.findByUserId(actor.id);
    if (!approver) throw new NotFoundException('Employee not found');
    if (isDeactivated(approver)) {
      throw new ForbiddenException(
        'Your account is deactivated. You cannot decide leave requests.',
      );
    }

    const leave = await this.leaveModel.findById(id).exec();
    if (!leave) throw new NotFoundException('Leave application not found');
    if (leave.status !== LeaveStatus.PENDING) {
      throw new BadRequestException('This request has already been decided');
    }
    if (!leave.currentApproverId?.equals(approver._id)) {
      throw new ForbiddenException(
        'This request is not waiting for your approval',
      );
    }

    const outcome = decideApproval(
      leave.approvals.map(toStepData),
      dto.status,
      dto.note ?? null,
      new Date(),
    );

    const owner = await this.employees.findById(String(leave.employeeId));
    const next = outcome.currentApproverId
      ? await this.employees.findById(outcome.currentApproverId)
      : null;
    const period = formatLeavePeriod(leave.startDate, leave.endDate);

    await withTransaction(this.connection, async (session) => {
      const result = await this.leaveModel
        .updateOne(
          {
            _id: leave._id,
            status: LeaveStatus.PENDING,
            currentApproverId: approver._id,
          },
          {
            $set: {
              approvals: outcome.steps,
              status: outcome.status,
              currentApproverId: outcome.currentApproverId,
            },
          },
          { session },
        )
        .exec();
      if (result.modifiedCount !== 1) {
        throw new ConflictException(
          'This request was just decided by someone else',
        );
      }

      if (next) {
        await this.notifications.notify(
          [next.userId],
          leaveRequestedContent({
            employeeName: owner ? fullName(owner) : 'An employee',
            leaveType: leave.type,
            period,
          }),
          session,
        );
      }
      if (outcome.status !== LeaveStatus.PENDING && owner) {
        await this.notifications.notify(
          [owner.userId],
          leaveDecisionContent({
            status: outcome.status,
            leaveType: leave.type,
            period,
          }),
          session,
        );
      }
    });

    const updated = await this.leaveModel.findById(leave._id).lean().exec();
    return { success: true, data: { ...updated, id: String(leave._id) } };
  }

  async list(actor: JwtPayload, query: PageQueryDto) {
    const me = await this.employees.findByUserId(actor.id);
    if (!me) throw new NotFoundException('Employee not found');

    const policy = await this.balances.policyFor(actor.email);
    const decidedSteps = {
      $elemMatch: {
        approverId: me._id,
        status: { $in: [LeaveStatus.APPROVED, LeaveStatus.REJECTED] },
      },
    };
    const mine = {
      $or: [
        { status: LeaveStatus.PENDING, currentApproverId: me._id },
        {
          'cancellation.status': LeaveStatus.PENDING,
          'cancellation.currentApproverId': me._id,
        },
        { approvals: decidedSteps },
        { 'cancellation.approvals': decidedSteps },
      ],
    };
    const waitingOnMe = { currentApproverId: me._id };
    const waitingCancellation = {
      'cancellation.status': LeaveStatus.PENDING,
      'cancellation.currentApproverId': me._id,
    };

    const [found, waitingLeaves, waitingCancellations] = await Promise.all([
      this.leaveModel
        .find(allOf(mine, cursorClause('createdAt', query.cursor)))
        .populate<{ employeeId: RequesterRef | null }>(
          'employeeId',
          'firstName lastName department position',
        )
        .sort(pageSort('createdAt'))
        .limit(query.limit + 1)
        .lean()
        .exec(),
      this.leaveModel.countDocuments(waitingOnMe).exec(),
      this.leaveModel.countDocuments(waitingCancellation).exec(),
    ]);
    const { rows, nextCursor } = slicePage(found, query.limit, createdAtOf);

    return {
      data: rows.map((leave) => ({
        id: String(leave._id),
        type: leave.type,
        startDate: leave.startDate,
        endDate: leave.endDate,
        reason: leave.reason,
        status: leave.status,
        createdAt: leave.createdAt,
        days: this.balances.workingDays(leave, policy),
        approvals: leave.approvals,
        cancellation: cancellationView(leave),
        employee: leave.employeeId
          ? {
              id: String(leave.employeeId._id),
              name: fullName(leave.employeeId),
              department: leave.employeeId.department ?? null,
              position: leave.employeeId.position,
            }
          : null,
        waitingForMe:
          leave.status === LeaveStatus.PENDING &&
          leave.currentApproverId?.equals(me._id) === true,
        waitingForCancellation:
          leave.status === LeaveStatus.APPROVED &&
          leave.cancellation?.status === LeaveStatus.PENDING &&
          leave.cancellation.currentApproverId?.equals(me._id) === true,
      })),
      nextCursor,
      waiting: waitingLeaves + waitingCancellations,
    };
  }
}
