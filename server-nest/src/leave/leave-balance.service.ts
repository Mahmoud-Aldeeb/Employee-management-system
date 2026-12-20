import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model, Types } from 'mongoose';
import { AuditAction } from '../audit/audit.types.js';
import { describeValues } from '../audit/audit-diff.js';
import { AuditService } from '../audit/audit.service.js';
import type { JwtPayload } from '../auth/strategies/jwt.strategy.js';
import { CompanySettingsService } from '../company-settings/company-settings.service.js';
import { fullName } from '../employees/employee-name.js';
import { EmployeesService } from '../employees/employees.service.js';
import { HolidaysService } from '../holidays/holidays.service.js';
import { LeaveStatus } from '../common/enums/leave-status.enum.js';
import { cairoDay } from '../common/utils/cairo-time.js';
import { LeaveApplication } from './schemas/leave-application.schema.js';
import { LeaveAllowance } from './schemas/leave-allowance.schema.js';
import type { SetLeaveAllowanceDto } from './dto/set-leave-allowance.dto.js';
import { countWorkingDays, type DateRange } from './policy/leave-calendar.js';
import {
  computeBalance,
  findBookingProblem,
  type LeaveAllowanceView,
  type LeaveRequestInput,
} from './policy/leave-balance.js';
import { leavePolicyFrom, type LeavePolicy } from './policy/leave-policy.js';

interface BookableEmployee {
  _id: Types.ObjectId;
  email: string;
  joinDate: Date;
}

@Injectable()
export class LeaveBalanceService {
  constructor(
    @InjectModel(LeaveApplication.name)
    private readonly leaveModel: Model<LeaveApplication>,
    @InjectModel(LeaveAllowance.name)
    private readonly allowanceModel: Model<LeaveAllowance>,
    private readonly settings: CompanySettingsService,
    private readonly holidays: HolidaysService,
    private readonly employees: EmployeesService,
    private readonly audit: AuditService,
  ) {}

  /** The statutory policy with the company's weekend days and holidays. */
  async policy(): Promise<LeavePolicy> {
    const [company, holidays] = await Promise.all([
      this.settings.get(),
      this.holidays.calendar(),
    ]);

    return leavePolicyFrom(company, holidays);
  }

  async getBalance(
    employee: BookableEmployee,
    year: number = cairoDay().getUTCFullYear(),
  ) {
    const [leaves, policy, allowances] = await Promise.all([
      this.loadBooked(employee._id),
      this.policy(),
      this.allowancesOf(employee._id),
    ]);

    return computeBalance({
      joinDate: employee.joinDate,
      year,
      leaves,
      policy,
      today: cairoDay(),
      allowance: allowances.get(year) ?? null,
    });
  }

  /** The balance an admin looks at, with whatever allowance is fixed on it. */
  async balanceOfEmployee(employeeId: string, year?: number) {
    return this.getBalance(await this.findEmployee(employeeId), year);
  }

  async setAllowance(
    employeeId: string,
    year: number,
    dto: SetLeaveAllowanceDto,
    actor: JwtPayload,
  ) {
    const employee = await this.findEmployee(employeeId);
    const reason = dto.reason.trim();

    await this.allowanceModel
      .findOneAndUpdate(
        { employeeId: employee._id, year },
        {
          $set: {
            days: dto.days,
            reason,
            setById: actor.id,
            setByEmail: actor.email,
          },
        },
        { upsert: true, new: true },
      )
      .exec();

    await this.audit.recordBestEffort({
      action: AuditAction.LEAVE_ALLOWANCE_SET,
      actor,
      targetId: employee._id,
      targetLabel: fullName(employee),
      changes: describeValues({ year, days: dto.days, reason }),
    });

    return this.getBalance(employee, year);
  }

  async clearAllowance(employeeId: string, year: number, actor: JwtPayload) {
    const employee = await this.findEmployee(employeeId);
    const removed = await this.allowanceModel
      .findOneAndDelete({ employeeId: employee._id, year })
      .lean()
      .exec();

    if (removed) {
      await this.audit.recordBestEffort({
        action: AuditAction.LEAVE_ALLOWANCE_CLEARED,
        actor,
        targetId: employee._id,
        targetLabel: fullName(employee),
        changes: describeValues({
          year,
          days: removed.days,
          reason: removed.reason,
        }),
      });
    }

    return this.getBalance(employee, year);
  }

  async assertCanBook(
    employee: BookableEmployee,
    request: LeaveRequestInput,
    excludeLeaveId?: string,
  ) {
    const [existing, policy, allowances] = await Promise.all([
      this.loadBooked(employee._id, excludeLeaveId),
      this.policy(),
      this.allowancesOf(employee._id),
    ]);
    const problem = findBookingProblem(request, {
      joinDate: employee.joinDate,
      existing,
      policy,
      allowanceFor: (year) => allowances.get(year) ?? null,
    });

    if (problem) throw new BadRequestException(problem);
  }

  workingDays(range: DateRange, policy: LeavePolicy) {
    return countWorkingDays(range, policy);
  }

  private async findEmployee(employeeId: string) {
    const employee = await this.employees.findById(employeeId);
    if (!employee) throw new NotFoundException('Employee not found');

    return employee;
  }

  private async allowancesOf(employeeId: Types.ObjectId) {
    const found = await this.allowanceModel.find({ employeeId }).lean().exec();

    return new Map<number, LeaveAllowanceView>(
      found.map((row) => [
        row.year,
        {
          days: row.days,
          reason: row.reason,
          setBy: row.setByEmail,
          setAt: (row.updatedAt ?? row.createdAt).toISOString(),
        },
      ]),
    );
  }

  private loadBooked(employeeId: Types.ObjectId, excludeLeaveId?: string) {
    return this.leaveModel
      .find({
        employeeId,
        status: { $in: [LeaveStatus.APPROVED, LeaveStatus.PENDING] },
        ...(excludeLeaveId ? { _id: { $ne: excludeLeaveId } } : {}),
      })
      .select('type status startDate endDate')
      .lean()
      .exec();
  }
}
