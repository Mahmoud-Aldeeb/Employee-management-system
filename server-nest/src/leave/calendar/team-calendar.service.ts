import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model, Types } from 'mongoose';
import type { JwtPayload } from '../../auth/strategies/jwt.strategy.js';
import { findDepartment } from '../../company-settings/company-settings.rules.js';
import { CompanySettingsService } from '../../company-settings/company-settings.service.js';
import { HolidaysService } from '../../holidays/holidays.service.js';
import { LeaveStatus } from '../../common/enums/leave-status.enum.js';
import { Role } from '../../common/enums/role.enum.js';
import { cairoDay } from '../../common/utils/cairo-time.js';
import { EmployeesService } from '../../employees/employees.service.js';
import { TeamCalendarQueryDto } from '../dto/team-calendar-query.dto.js';
import { leavePolicyFrom, type LeavePolicy } from '../policy/leave-policy.js';
import { LeaveApplication } from '../schemas/leave-application.schema.js';
import {
  buildTeamCalendar,
  currentMonthKey,
  monthRange,
  type CalendarLeave,
  type CalendarViewer,
} from './team-calendar.builder.js';

interface PopulatedEmployee {
  _id: Types.ObjectId;
  firstName: string;
  lastName: string;
  department?: string;
  isDeleted: boolean;
}

interface VisibilityClause {
  status: LeaveStatus | { $in: LeaveStatus[] };
  employeeId?: Types.ObjectId | { $in: Types.ObjectId[] };
}

const LIVE_STATUSES = [LeaveStatus.APPROVED, LeaveStatus.PENDING];

@Injectable()
export class TeamCalendarService {
  constructor(
    @InjectModel(LeaveApplication.name)
    private readonly leaveModel: Model<LeaveApplication>,
    private readonly employees: EmployeesService,
    private readonly settings: CompanySettingsService,
    private readonly holidays: HolidaysService,
  ) {}

  async getCalendar(user: JwtPayload, query: TeamCalendarQueryDto) {
    const today = cairoDay();
    const month = query.month ?? currentMonthKey(today);
    const settings = await this.settings.forEmail(user.email);
    const policy = leavePolicyFrom(
      settings,
      await this.holidays.calendarFor(user.email),
    );

    if (
      query.department &&
      !findDepartment(settings.departments, query.department)
    ) {
      throw new BadRequestException('Unknown department');
    }

    if (user.role === Role.ADMIN) {
      const clauses = await this.adminClauses(query.department, user.email);
      return this.render(
        month,
        today,
        { isAdmin: true, employeeId: null },
        clauses,
        policy,
      );
    }

    const employee = await this.employees.findByUserId(user.id);
    if (!employee) throw new NotFoundException('Employee not found');

    const clauses = await this.employeeClauses(
      employee._id,
      employee.department,
      employee.email,
    );
    return this.render(
      month,
      today,
      { isAdmin: false, employeeId: String(employee._id) },
      clauses,
      policy,
    );
  }

  private async adminClauses(
    department: string | undefined,
    viewerEmail: string,
  ): Promise<VisibilityClause[]> {
    if (!department) return [{ status: { $in: LIVE_STATUSES } }];

    const ids = await this.employees.findActiveIdsByDepartment(
      department,
      viewerEmail,
    );
    return [{ employeeId: { $in: ids }, status: { $in: LIVE_STATUSES } }];
  }

  private async employeeClauses(
    employeeId: Types.ObjectId,
    department: string | undefined,
    viewerEmail: string,
  ): Promise<VisibilityClause[]> {
    const clauses: VisibilityClause[] = [
      { employeeId, status: { $in: LIVE_STATUSES } },
    ];

    if (department) {
      const ids = await this.employees.findActiveIdsByDepartment(
        department,
        viewerEmail,
      );
      clauses.push({ employeeId: { $in: ids }, status: LeaveStatus.APPROVED });
    }

    return clauses;
  }

  private async render(
    month: string,
    today: Date,
    viewer: CalendarViewer,
    clauses: VisibilityClause[],
    policy: LeavePolicy,
  ) {
    const { start, end } = monthRange(month);

    const leaves = await this.leaveModel
      .find({
        startDate: { $lte: end },
        endDate: { $gte: start },
        $or: clauses,
      })
      .populate<{ employeeId: PopulatedEmployee | null }>(
        'employeeId',
        'firstName lastName department isDeleted',
      )
      .lean()
      .exec();

    const calendarLeaves = leaves.flatMap((leave): CalendarLeave[] => {
      const employee = leave.employeeId;
      if (!employee || employee.isDeleted) return [];

      return [
        {
          id: String(leave._id),
          employeeId: String(employee._id),
          employeeName: `${employee.firstName} ${employee.lastName}`,
          department: employee.department ?? null,
          type: leave.type,
          status: leave.status,
          cancellationPending:
            leave.cancellation?.status === LeaveStatus.PENDING,
          startDate: leave.startDate,
          endDate: leave.endDate,
        },
      ];
    });

    return buildTeamCalendar({
      month,
      today,
      leaves: calendarLeaves,
      viewer,
      policy,
    });
  }
}
