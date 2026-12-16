import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import type { ClientSession, Connection, Model, Types } from 'mongoose';
import type { JwtPayload } from '../../auth/strategies/jwt.strategy.js';
import { lateAfterMinutes } from '../../company-settings/company-settings.rules.js';
import { CompanySettingsService } from '../../company-settings/company-settings.service.js';
import { HolidaysService } from '../../holidays/holidays.service.js';
import { LeaveStatus } from '../../common/enums/leave-status.enum.js';
import { cairoDay, formatCairoDate } from '../../common/utils/cairo-time.js';
import {
  createdAtOf,
  cursorClause,
  pageSort,
  slicePage,
} from '../../common/pagination/cursor.js';
import { allOf } from '../../common/pagination/mongo-filter.js';
import type { PageQueryDto } from '../../common/pagination/page-query.dto.js';
import { isDuplicateKeyError } from '../../common/utils/mongo-errors.js';
import { withTransaction } from '../../common/utils/with-transaction.js';
import { fullName } from '../../employees/employee-name.js';
import { EmployeesService } from '../../employees/employees.service.js';
import {
  decideApproval,
  openApprovals,
  type ApprovalStepData,
} from '../../leave/approval-flow.js';
import { startOfUtcDay } from '../../leave/policy/leave-calendar.js';
import type { ApprovalStep } from '../../leave/schemas/approval-step.schema.js';
import {
  correctionDecidedContent,
  correctionRequestedContent,
} from '../../notifications/notification-content.js';
import { NotificationPublisher } from '../../notifications/notification-publisher.service.js';
import {
  AttendanceCorrection,
  type AttendanceSnapshot,
} from '../schemas/attendance-correction.schema.js';
import { Attendance } from '../schemas/attendance.schema.js';
import {
  cairoInstant,
  DEFAULT_WORKDAY_RULES,
  planCorrection,
  type AttendanceFields,
  type CorrectionInput,
  type DayRecord,
  type WorkdayRules,
} from './correction-rules.js';
import type { CreateCorrectionDto } from './dto/create-correction.dto.js';
import type { DecideCorrectionDto } from './dto/decide-correction.dto.js';
import type { ListCorrectionsQueryDto } from './dto/list-corrections-query.dto.js';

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

function toSnapshot(
  record: AttendanceFields,
  autoClosed: boolean,
): AttendanceSnapshot {
  return { ...record, autoClosed };
}

function toView(
  correction: Omit<AttendanceCorrection, 'employeeId'> & { _id: unknown },
) {
  return {
    id: String(correction._id),
    type: correction.type,
    date: correction.date,
    reason: correction.reason,
    evidenceUrl: correction.evidenceUrl,
    proposedCheckIn: correction.proposedCheckIn,
    proposedCheckOut: correction.proposedCheckOut,
    status: correction.status,
    createdAt: correction.createdAt,
    approvals: correction.approvals,
    previous: correction.previous,
    applied: correction.applied,
  };
}

function toEmployeeView(employee: RequesterRef | null) {
  return employee
    ? {
        id: String(employee._id),
        name: fullName(employee),
        department: employee.department ?? null,
        position: employee.position,
      }
    : null;
}

@Injectable()
export class AttendanceCorrectionsService {
  constructor(
    @InjectModel(AttendanceCorrection.name)
    private readonly correctionModel: Model<AttendanceCorrection>,
    @InjectModel(Attendance.name)
    private readonly attendanceModel: Model<Attendance>,
    @InjectConnection() private readonly connection: Connection,
    private readonly employees: EmployeesService,
    private readonly notifications: NotificationPublisher,
    private readonly settings: CompanySettingsService,
    private readonly holidays: HolidaysService,
  ) {}

  async create(userId: string, dto: CreateCorrectionDto) {
    const employee = await this.employees.findByUserId(userId);
    if (!employee) throw new NotFoundException('Employee not found');
    if (employee.isDeleted) {
      throw new ForbiddenException(
        'Your account is deactivated. You cannot request corrections.',
      );
    }

    const date = startOfUtcDay(new Date(dto.date));
    const input: CorrectionInput = {
      type: dto.type,
      date,
      checkIn: dto.checkIn ? cairoInstant(date, dto.checkIn) : null,
      checkOut: dto.checkOut ? cairoInstant(date, dto.checkOut) : null,
    };

    const existing = await this.dayRecord(employee._id, date);
    const workday = await this.workdayRules(employee);
    const plan = planCorrection(input, existing, cairoDay(), workday);
    if (!plan.ok) throw new BadRequestException(plan.problem);

    const approvers = (await this.employees.findApprovers(employee)).slice(
      0,
      1,
    );
    if (employee.managerId && approvers.length === 0) {
      throw new BadRequestException(
        'Your manager is not available right now. Ask an admin to update your reporting line.',
      );
    }
    const flow = openApprovals(approvers, new Date());
    const automatic = flow.status === LeaveStatus.APPROVED;

    try {
      const correction = await withTransaction(
        this.connection,
        async (session) => {
          const [created] = await this.correctionModel.create(
            [
              {
                employeeId: employee._id,
                date,
                type: dto.type,
                reason: dto.reason,
                evidenceUrl: dto.evidenceUrl ?? null,
                proposedCheckIn: input.checkIn,
                proposedCheckOut: input.checkOut,
                status: flow.status,
                approvals: flow.steps,
                currentApproverId: flow.currentApproverId,
                previous:
                  automatic && existing
                    ? toSnapshot(existing, existing.autoClosed)
                    : null,
                applied: automatic ? toSnapshot(plan.fields, false) : null,
              },
            ],
            { session },
          );

          if (automatic) {
            await this.applyFields(employee._id, date, plan.fields, session);
          } else {
            await this.notifications.notify(
              [approvers[0].userId],
              correctionRequestedContent({
                employeeName: fullName(employee),
                date: formatCairoDate(date),
              }),
              session,
            );
          }

          return created;
        },
      );

      return { success: true, data: toView(correction) };
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        throw new ConflictException(
          'There is already a pending correction for this day',
        );
      }
      throw error;
    }
  }

  async decide(id: string, dto: DecideCorrectionDto, actor: JwtPayload) {
    const approver = await this.employees.findByUserId(actor.id);
    if (!approver) throw new NotFoundException('Employee not found');

    const correction = await this.correctionModel.findById(id).exec();
    if (!correction)
      throw new NotFoundException('Correction request not found');
    if (correction.status !== LeaveStatus.PENDING) {
      throw new BadRequestException('This request has already been decided');
    }
    if (!correction.currentApproverId?.equals(approver._id)) {
      throw new ForbiddenException(
        'This request is not waiting for your approval',
      );
    }

    const outcome = decideApproval(
      correction.approvals.map(toStepData),
      dto.status,
      dto.note ?? null,
      new Date(),
    );

    const owner = await this.employees.findById(String(correction.employeeId));
    const workday = owner
      ? await this.workdayRules(owner)
      : DEFAULT_WORKDAY_RULES;
    const applied =
      outcome.status === LeaveStatus.APPROVED
        ? await this.plannedFields(correction, workday)
        : null;

    const dayLabel = formatCairoDate(correction.date);

    await withTransaction(this.connection, async (session) => {
      const changes: Record<string, unknown> = {
        approvals: outcome.steps,
        status: outcome.status,
        currentApproverId: outcome.currentApproverId,
      };
      if (applied) {
        const previous = await this.dayRecord(
          correction.employeeId,
          correction.date,
          session,
        );
        changes.previous = previous
          ? toSnapshot(previous, previous.autoClosed)
          : null;
        changes.applied = toSnapshot(applied, false);
      }

      const result = await this.correctionModel
        .updateOne(
          {
            _id: correction._id,
            status: LeaveStatus.PENDING,
            currentApproverId: approver._id,
          },
          { $set: changes },
          { session },
        )
        .exec();
      if (result.modifiedCount !== 1) {
        throw new ConflictException(
          'This request was just decided by someone else',
        );
      }

      if (applied) {
        await this.applyFields(
          correction.employeeId,
          correction.date,
          applied,
          session,
        );
      }
      if (owner) {
        await this.notifications.notify(
          [owner.userId],
          correctionDecidedContent({ status: outcome.status, date: dayLabel }),
          session,
        );
      }
    });

    const updated = await this.correctionModel
      .findById(correction._id)
      .lean()
      .exec();

    return { success: true, data: updated ? toView(updated) : null };
  }

  async listMine(userId: string, query: PageQueryDto) {
    const employee = await this.employees.findByUserId(userId);
    if (!employee) throw new NotFoundException('Employee not found');

    const scope = { employeeId: employee._id };
    const [found, total] = await Promise.all([
      this.correctionModel
        .find(allOf(scope, cursorClause('createdAt', query.cursor)))
        .sort(pageSort('createdAt'))
        .limit(query.limit + 1)
        .lean()
        .exec(),
      query.cursor
        ? Promise.resolve(undefined)
        : this.correctionModel.countDocuments(scope).exec(),
    ]);
    const { rows, nextCursor } = slicePage(found, query.limit, createdAtOf);

    return {
      data: rows.map(toView),
      nextCursor,
      ...(total === undefined ? {} : { total }),
    };
  }

  async listApprovals(actor: JwtPayload, query: PageQueryDto) {
    const me = await this.employees.findByUserId(actor.id);
    if (!me) throw new NotFoundException('Employee not found');

    const mine = {
      $or: [
        { status: LeaveStatus.PENDING, currentApproverId: me._id },
        {
          approvals: {
            $elemMatch: {
              approverId: me._id,
              status: { $in: [LeaveStatus.APPROVED, LeaveStatus.REJECTED] },
            },
          },
        },
      ],
    };

    const [found, waiting] = await Promise.all([
      this.correctionModel
        .find(allOf(mine, cursorClause('createdAt', query.cursor)))
        .populate<{ employeeId: RequesterRef | null }>(
          'employeeId',
          'firstName lastName department position',
        )
        .sort(pageSort('createdAt'))
        .limit(query.limit + 1)
        .lean()
        .exec(),
      this.correctionModel
        .countDocuments({
          status: LeaveStatus.PENDING,
          currentApproverId: me._id,
        })
        .exec(),
    ]);
    const { rows, nextCursor } = slicePage(found, query.limit, createdAtOf);

    return {
      data: rows.map((correction) => ({
        ...toView(correction),
        employee: toEmployeeView(correction.employeeId),
        waitingForMe:
          correction.status === LeaveStatus.PENDING &&
          correction.currentApproverId?.equals(me._id) === true,
      })),
      nextCursor,
      waiting,
    };
  }

  async listAll(query: ListCorrectionsQueryDto, actor: JwtPayload) {
    const term = query.search?.trim();
    const matches = term
      ? await this.employees.findIdsByName(term, actor.email)
      : null;
    const scope = allOf(
      query.status ? { status: query.status } : null,
      { employeeId: { $in: await this.employees.idsInScope(actor.email) } },
      matches ? { employeeId: { $in: matches } } : null,
    );

    const [found, total] = await Promise.all([
      this.correctionModel
        .find(allOf(scope, cursorClause('createdAt', query.cursor)))
        .populate<{ employeeId: RequesterRef | null }>(
          'employeeId',
          'firstName lastName department position',
        )
        .sort(pageSort('createdAt'))
        .limit(query.limit + 1)
        .lean()
        .exec(),
      query.cursor
        ? Promise.resolve(undefined)
        : this.correctionModel.countDocuments(scope).exec(),
    ]);
    const { rows, nextCursor } = slicePage(found, query.limit, createdAtOf);

    return {
      data: rows.map((correction) => ({
        ...toView(correction),
        employee: toEmployeeView(correction.employeeId),
      })),
      nextCursor,
      ...(total === undefined ? {} : { total }),
    };
  }

  private async workdayRules(employee: { email: string }) {
    const [settings, holidays] = await Promise.all([
      this.settings.forEmail(employee.email),
      this.holidays.calendarFor(employee.email),
    ]);

    return {
      weekendDays: settings.weekendDays,
      lateAfterMinutes: lateAfterMinutes(settings),
      holidays,
    } satisfies WorkdayRules;
  }

  private async plannedFields(
    correction: AttendanceCorrection,
    workday: WorkdayRules,
  ) {
    const plan = planCorrection(
      {
        type: correction.type,
        date: correction.date,
        checkIn: correction.proposedCheckIn,
        checkOut: correction.proposedCheckOut,
      },
      await this.dayRecord(correction.employeeId, correction.date),
      cairoDay(correction.createdAt),
      workday,
    );
    if (!plan.ok) {
      throw new BadRequestException(
        `This correction can no longer be applied: ${plan.problem}`,
      );
    }

    return plan.fields;
  }

  private async dayRecord(
    employeeId: Types.ObjectId,
    date: Date,
    session?: ClientSession,
  ): Promise<DayRecord | null> {
    const record = await this.attendanceModel
      .findOne({ employeeId, date })
      .session(session ?? null)
      .lean()
      .exec();
    if (!record) return null;

    return {
      checkIn: record.checkIn,
      checkOut: record.checkOut,
      status: record.status,
      workingHours: record.workingHours,
      dayType: record.dayType,
      autoClosed: record.autoClosed === true,
    };
  }

  private async applyFields(
    employeeId: Types.ObjectId,
    date: Date,
    fields: AttendanceFields,
    session: ClientSession,
  ) {
    await this.attendanceModel
      .updateOne(
        { employeeId, date },
        { $set: { ...fields, corrected: true, autoClosed: false } },
        { upsert: true, session },
      )
      .exec();
  }
}
