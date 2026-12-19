import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import type { ClientSession, Connection, Model, Types } from 'mongoose';
import { AuditService } from '../../audit/audit.service.js';
import { describeValues } from '../../audit/audit-diff.js';
import { AuditAction } from '../../audit/audit.types.js';
import type { JwtPayload } from '../../auth/strategies/jwt.strategy.js';
import { lateAfterMinutes } from '../../company-settings/company-settings.rules.js';
import { CompanySettingsService } from '../../company-settings/company-settings.service.js';
import { HolidaysService } from '../../holidays/holidays.service.js';
import { LeaveStatus } from '../../common/enums/leave-status.enum.js';
import { Role } from '../../common/enums/role.enum.js';
import { cairoDay, formatCairoDate } from '../../common/utils/cairo-time.js';
import {
  createdAtOf,
  cursorClause,
  pageSort,
  slicePage,
} from '../../common/pagination/cursor.js';
import { allOf } from '../../common/pagination/mongo-filter.js';
import { waitingLongerThan } from '../../common/utils/waiting.js';
import type { PageQueryDto } from '../../common/pagination/page-query.dto.js';
import { isDuplicateKeyError } from '../../common/utils/mongo-errors.js';
import { withTransaction } from '../../common/utils/with-transaction.js';
import { fullName } from '../../employees/employee-name.js';
import { EmployeesService } from '../../employees/employees.service.js';
import {
  documentProblem,
  safeOriginalName,
  sniffDocumentType,
  storedNameFor,
  type UploadedDocument,
} from '../../documents/document-rules.js';
import { DocumentStorageService } from '../../documents/document-storage.service.js';
import {
  currentStepOf,
  decideApproval,
  forceApproval,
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
    evidence: correction.evidenceFile
      ? {
          name: correction.evidenceFile.originalName,
          mimeType: correction.evidenceFile.mimeType,
          sizeBytes: correction.evidenceFile.sizeBytes,
          downloadUrl: `/attendance/corrections/${String(correction._id)}/evidence`,
        }
      : null,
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
    private readonly audit: AuditService,
    private readonly storage: DocumentStorageService,
  ) {}

  async create(
    userId: string,
    dto: CreateCorrectionDto,
    evidence?: UploadedDocument,
  ) {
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
    const workday = await this.workdayRules();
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
    const flow = openApprovals(approvers);

    const problem = evidence ? documentProblem(evidence) : null;
    if (problem) throw new BadRequestException(problem);
    const savedEvidence = evidence
      ? {
          storedName: storedNameFor(sniffDocumentType(evidence.buffer)!),
          originalName: safeOriginalName(evidence.originalname),
          mimeType: sniffDocumentType(evidence.buffer)!,
          sizeBytes: evidence.size,
        }
      : null;
    if (savedEvidence) {
      await this.storage.save(savedEvidence.storedName, evidence!.buffer);
    }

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
                evidenceFile: savedEvidence,
                proposedCheckIn: input.checkIn,
                proposedCheckOut: input.checkOut,
                status: flow.status,
                approvals: flow.steps,
                currentApproverId: flow.currentApproverId,
                previous: null,
                applied: null,
              },
            ],
            { session },
          );

          const content = correctionRequestedContent({
            employeeName: fullName(employee),
            date: formatCairoDate(date),
          });
          if (flow.currentApproverId) {
            await this.notifications.notify(
              [approvers[0].userId],
              content,
              session,
            );
          } else {
            // Nobody sits above the employee, so an admin decides it.
            await this.notifications.notifyAdmins(content, session);
          }

          return created;
        },
      );

      return { success: true, data: toView(correction) };
    } catch (error) {
      if (savedEvidence) {
        await this.storage.remove(savedEvidence.storedName).catch(() => undefined);
      }
      if (isDuplicateKeyError(error)) {
        throw new ConflictException(
          'There is already a pending correction for this day',
        );
      }
      throw error;
    }
  }

  /**
   * The file an employee attached, for the employee, their approver or an
   * admin. Nothing is served from a public URL: every byte passes these checks.
   */
  async evidenceFor(correctionId: string, actor: JwtPayload) {
    const correction = await this.correctionModel
      .findById(correctionId)
      .lean()
      .exec();
    if (!correction) throw new NotFoundException('Correction not found');
    if (!correction.evidenceFile) {
      throw new NotFoundException('This request has no attached file');
    }

    const employee = await this.employees.findByUserId(actor.id);
    const employeeId = employee ? String(employee._id) : null;
    const isOwner =
      employeeId !== null && employeeId === String(correction.employeeId);
    // An approval step names the approver's employee record, not their account.
    const isApprover =
      employeeId !== null &&
      correction.approvals.some(
        (step) => step.approverId && String(step.approverId) === employeeId,
      );
    if (!isOwner && !isApprover && actor.role !== Role.ADMIN) {
      throw new ForbiddenException(
        'You can only open the file of a request you are part of',
      );
    }

    return {
      stream: await this.storage.open(correction.evidenceFile.storedName),
      name: correction.evidenceFile.originalName,
      mimeType: correction.evidenceFile.mimeType,
      sizeBytes: correction.evidenceFile.sizeBytes,
    };
  }

  /**
   * The direct manager decides a correction. An admin can decide it too, at
   * whatever step it reached, and the decision closes the chain.
   */
  async decide(id: string, dto: DecideCorrectionDto, actor: JwtPayload) {
    const isAdmin = actor.role === Role.ADMIN;
    const approver = isAdmin
      ? null
      : await this.employees.findByUserId(actor.id);
    if (!isAdmin && !approver) {
      throw new NotFoundException('Employee not found');
    }

    const correction = await this.correctionModel.findById(id).exec();
    if (!correction)
      throw new NotFoundException('Correction request not found');
    if (correction.status !== LeaveStatus.PENDING) {
      throw new BadRequestException('This request has already been decided');
    }

    const owner = await this.employees.findById(String(correction.employeeId));
    if (isAdmin) {
      assertNotOwnRequest(actor, correction.employeeId, owner);
    } else if (!correction.currentApproverId?.equals(approver!._id)) {
      throw new ForbiddenException(
        'This request is not waiting for your approval',
      );
    }

    const now = new Date();
    const note = dto.note ?? null;
    const steps = correction.approvals.map(toStepData);
    const waitingStep = currentStepOf(steps);
    if (!waitingStep) {
      throw new BadRequestException(
        'This correction request has no step waiting for a decision',
      );
    }
    const wasWaitingFor = waitingStep.approverName;
    const outcome = isAdmin
      ? forceApproval(steps, dto.status, note, now, actor.email)
      : decideApproval(steps, dto.status, note, now);

    const workday = owner ? await this.workdayRules() : DEFAULT_WORKDAY_RULES;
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
            ...(isAdmin ? {} : { currentApproverId: approver!._id }),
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

      await this.audit.record(
        {
          action:
            dto.status === LeaveStatus.APPROVED
              ? AuditAction.CORRECTION_APPROVED
              : AuditAction.CORRECTION_REJECTED,
          actor,
          targetId: correction._id,
          targetLabel: owner ? fullName(owner) : '',
          changes: describeValues({
            day: dayLabel,
            correctionType: correction.type,
            decision: dto.status,
            leaveStatus: outcome.status,
            decidedBy: isAdmin ? 'admin override' : 'manager',
            ...(isAdmin && wasWaitingFor ? { wasWaitingFor } : {}),
            ...(note ? { note } : {}),
          }),
        },
        session,
      );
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

  async listAll(query: ListCorrectionsQueryDto) {
    const term = query.search?.trim();
    const matches = term ? await this.employees.findIdsByName(term) : null;
    const scope = allOf(
      waitingLongerThan(query.waitingDays) ??
        (query.status ? { status: query.status } : null),
      { employeeId: { $in: await this.employees.allIds() } },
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

  private async workdayRules() {
    const [settings, holidays] = await Promise.all([
      this.settings.get(),
      this.holidays.calendar(),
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

/**
 * An admin decides anyone's correction except their own: the override is there
 * to unblock other people.
 */
function assertNotOwnRequest(
  actor: JwtPayload,
  employeeId: unknown,
  owner: { userId?: Types.ObjectId | null } | null,
) {
  const sameAccount = owner?.userId
    ? owner.userId.toString() === actor.id
    : false;
  const sameRecord =
    actor.employeeId !== null && actor.employeeId === String(employeeId);

  if (sameAccount || sameRecord) {
    throw new ForbiddenException(
      'You cannot decide your own correction request',
    );
  }
}
