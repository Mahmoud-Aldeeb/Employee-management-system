import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import type { Connection, Model } from 'mongoose';
import { AuditService } from '../audit/audit.service.js';
import { describeValues } from '../audit/audit-diff.js';
import { AuditAction } from '../audit/audit.types.js';
import type { JwtPayload } from '../auth/strategies/jwt.strategy.js';
import { LeaveStatus } from '../common/enums/leave-status.enum.js';
import { Role } from '../common/enums/role.enum.js';
import { cairoDay } from '../common/utils/cairo-time.js';
import { withTransaction } from '../common/utils/with-transaction.js';
import { fullName } from '../employees/employee-name.js';
import { EmployeesService } from '../employees/employees.service.js';
import {
  leaveCancellationDecidedContent,
  leaveCancellationRequestedContent,
  leaveWithdrawnContent,
} from '../notifications/notification-content.js';
import { NotificationPublisher } from '../notifications/notification-publisher.service.js';
import {
  cancellationRequestProblem,
  tidyCancellationReason,
  withdrawalProblem,
} from './cancellation.js';
import {
  decideApproval,
  forceApproval,
  openApprovals,
  type ApprovalState,
  type ApprovalStepData,
} from './approval-flow.js';
import type { DecideLeaveDto } from './dto/decide-leave.dto.js';
import type { RequestCancellationDto } from './dto/request-cancellation.dto.js';
import { formatLeavePeriod } from './leave-period.js';
import type { ApprovalStep } from './schemas/approval-step.schema.js';
import { LeaveApplication } from './schemas/leave-application.schema.js';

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

/**
 * Leaving a leave: the employee withdraws a request nobody has decided yet,
 * or asks for an approved one to be cancelled. Both paths end in the same
 * place, a leave with the CANCELLED status, which no longer takes days from
 * the balance and no longer shows on the calendar or in the absence run.
 */
@Injectable()
export class LeaveCancellationsService {
  constructor(
    @InjectModel(LeaveApplication.name)
    private readonly leaveModel: Model<LeaveApplication>,
    @InjectConnection() private readonly connection: Connection,
    private readonly employees: EmployeesService,
    private readonly notifications: NotificationPublisher,
    private readonly audit: AuditService,
  ) {}

  /** An employee takes back a request that is still waiting for approval. */
  async withdraw(id: string, dto: RequestCancellationDto, actor: JwtPayload) {
    const employee = await this.employees.findByUserId(actor.id);
    if (!employee) throw new NotFoundException('Employee not found');

    const leave = await this.leaveModel.findById(id).exec();
    if (!leave) throw new NotFoundException('Leave application not found');
    if (!leave.employeeId.equals(employee._id)) {
      throw new ForbiddenException('This leave request is not yours');
    }

    const problem = withdrawalProblem(leave);
    if (problem) throw new BadRequestException(problem);

    const now = new Date();
    const reason = tidyCancellationReason(dto.reason);
    const waitingApproverId = leave.currentApproverId;
    const period = formatLeavePeriod(leave.startDate, leave.endDate);

    await withTransaction(this.connection, async (session) => {
      const result = await this.leaveModel
        .updateOne(
          { _id: leave._id, status: LeaveStatus.PENDING },
          {
            $set: {
              status: LeaveStatus.CANCELLED,
              currentApproverId: null,
              cancelledAt: now,
              cancellation: {
                status: LeaveStatus.APPROVED,
                requestedAt: now,
                reason,
                withdrawn: true,
                approvals: [],
                currentApproverId: null,
                decidedAt: now,
              },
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

      if (waitingApproverId) {
        const approver = await this.employees.findById(
          String(waitingApproverId),
        );
        if (approver) {
          await this.notifications.notify(
            [approver.userId],
            leaveWithdrawnContent({
              employeeName: fullName(employee),
              leaveType: leave.type,
              period,
            }),
            session,
          );
        }
      }

      await this.audit.record(
        {
          action: AuditAction.LEAVE_CANCELLED,
          actor,
          targetId: leave._id,
          targetLabel: fullName(employee),
          changes: describeValues({
            status: LeaveStatus.CANCELLED,
            leaveType: leave.type,
            period,
            withdrawn: true,
            ...(reason ? { reason } : {}),
          }),
        },
        session,
      );
    });

    const updated = await this.leaveModel.findById(leave._id).lean().exec();
    return { success: true, data: { ...updated, id: String(leave._id) } };
  }

  /** An employee asks for an approved leave to be cancelled. */
  async request(
    id: string,
    dto: RequestCancellationDto,
    actor: JwtPayload,
  ) {
    const employee = await this.employees.findByUserId(actor.id);
    if (!employee) throw new NotFoundException('Employee not found');
    if (employee.isDeleted) {
      throw new ForbiddenException(
        'Your account is deactivated, You cannot cancel leave.',
      );
    }

    const leave = await this.leaveModel.findById(id).exec();
    if (!leave) throw new NotFoundException('Leave application not found');
    if (!leave.employeeId.equals(employee._id)) {
      throw new ForbiddenException('This leave request is not yours');
    }

    const problem = cancellationRequestProblem(leave, cairoDay());
    if (problem) throw new BadRequestException(problem);

    const approvers = await this.employees.findApprovers(employee);
    if (employee.managerId && approvers.length === 0) {
      throw new BadRequestException(
        'Your manager is not available right now. Ask an admin to update your reporting line.',
      );
    }

    const now = new Date();
    const flow = openApprovals(approvers);
    const settled = flow.status === LeaveStatus.APPROVED;
    const period = formatLeavePeriod(leave.startDate, leave.endDate);
    const reason = tidyCancellationReason(dto.reason);

    await withTransaction(this.connection, async (session) => {
      const result = await this.leaveModel
        .updateOne(
          {
            _id: leave._id,
            status: LeaveStatus.APPROVED,
            'cancellation.status': { $ne: LeaveStatus.PENDING },
          },
          {
            $set: {
              cancellation: {
                status: flow.status,
                requestedAt: now,
                reason,
                withdrawn: false,
                approvals: flow.steps,
                currentApproverId: flow.currentApproverId,
                decidedAt: settled ? now : null,
              },
              ...(settled
                ? { status: LeaveStatus.CANCELLED, cancelledAt: now }
                : {}),
            },
          },
          { session },
        )
        .exec();
      if (result.modifiedCount !== 1) {
        throw new ConflictException(
          'This leave changed while the cancellation was being requested',
        );
      }

      const asked = leaveCancellationRequestedContent({
        employeeName: fullName(employee),
        leaveType: leave.type,
        period,
      });
      if (flow.currentApproverId && approvers[0]) {
        await this.notifications.notify([approvers[0].userId], asked, session);
      } else if (flow.status === LeaveStatus.PENDING) {
        // Nobody sits above the employee, so an admin decides the cancellation.
        await this.notifications.notifyAdmins(asked, session);
      } else {
        await this.notifications.notify(
          [employee.userId],
          leaveCancellationDecidedContent({
            status: LeaveStatus.APPROVED,
            leaveType: leave.type,
            period,
          }),
          session,
        );
      }

      await this.audit.record(
        {
          action: settled
            ? AuditAction.LEAVE_CANCELLED
            : AuditAction.LEAVE_CANCELLATION_REQUESTED,
          actor,
          targetId: leave._id,
          targetLabel: fullName(employee),
          changes: describeValues({
            leaveType: leave.type,
            period,
            cancellation: flow.status,
            ...(reason ? { reason } : {}),
          }),
        },
        session,
      );
    });

    const updated = await this.leaveModel.findById(leave._id).lean().exec();
    return { success: true, data: { ...updated, id: String(leave._id) } };
  }

  /** The manager the cancellation waits for, or an admin, decides it. */
  async decide(id: string, dto: DecideLeaveDto, actor: JwtPayload) {
    const leave = await this.leaveModel.findById(id).exec();
    if (!leave) throw new NotFoundException('Leave application not found');
    if (
      !leave.cancellation ||
      leave.cancellation.status !== LeaveStatus.PENDING
    ) {
      throw new BadRequestException(
        'No cancellation of this leave is waiting for a decision',
      );
    }

    const isAdmin = actor.role === Role.ADMIN;
    const approver = isAdmin ? null : await this.employees.findByUserId(actor.id);
    if (!isAdmin && !approver) throw new NotFoundException('Employee not found');
    if (
      !isAdmin &&
      !leave.cancellation.currentApproverId?.equals(approver!._id)
    ) {
      throw new ForbiddenException(
        'This cancellation is not waiting for your approval',
      );
    }

    const now = new Date();
    const note = dto.note ?? null;
    const steps = leave.cancellation.approvals.map(toStepData);
    const outcome: ApprovalState = isAdmin
      ? forceApproval(steps, dto.status, note, now, actor.email)
      : decideApproval(steps, dto.status, note, now);

    const owner = await this.employees.findById(String(leave.employeeId));
    const next = outcome.currentApproverId
      ? await this.employees.findById(outcome.currentApproverId)
      : null;
    const finished = outcome.status !== LeaveStatus.PENDING;
    const cancelled = outcome.status === LeaveStatus.APPROVED;
    const period = formatLeavePeriod(leave.startDate, leave.endDate);

    await withTransaction(this.connection, async (session) => {
      const result = await this.leaveModel
        .updateOne(
          {
            _id: leave._id,
            'cancellation.status': LeaveStatus.PENDING,
            ...(isAdmin
              ? {}
              : { 'cancellation.currentApproverId': approver!._id }),
          },
          {
            $set: {
              'cancellation.status': outcome.status,
              'cancellation.approvals': outcome.steps,
              'cancellation.currentApproverId': outcome.currentApproverId,
              'cancellation.decidedAt': finished ? now : null,
              ...(cancelled
                ? { status: LeaveStatus.CANCELLED, cancelledAt: now }
                : {}),
            },
          },
          { session },
        )
        .exec();
      if (result.modifiedCount !== 1) {
        throw new ConflictException(
          'This cancellation was just decided by someone else',
        );
      }

      if (next && owner) {
        await this.notifications.notify(
          [next.userId],
          leaveCancellationRequestedContent({
            employeeName: fullName(owner),
            leaveType: leave.type,
            period,
          }),
          session,
        );
      }
      if (finished && owner) {
        await this.notifications.notify(
          [owner.userId],
          leaveCancellationDecidedContent({
            status: outcome.status,
            leaveType: leave.type,
            period,
          }),
          session,
        );
      }

      if (finished) {
        await this.audit.record(
          {
            action: AuditAction.LEAVE_CANCELLATION_DECIDED,
            actor,
            targetId: leave._id,
            targetLabel: owner ? fullName(owner) : '',
            changes: describeValues({
              cancellation: outcome.status,
              leaveType: leave.type,
              period,
              ...(note ? { note } : {}),
            }),
          },
          session,
        );
      }
    });

    const updated = await this.leaveModel.findById(leave._id).lean().exec();
    return { success: true, data: { ...updated, id: String(leave._id) } };
  }
}
