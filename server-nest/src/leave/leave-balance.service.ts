import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model, Types } from 'mongoose';
import { CompanySettingsService } from '../company-settings/company-settings.service.js';
import { HolidaysService } from '../holidays/holidays.service.js';
import { LeaveStatus } from '../common/enums/leave-status.enum.js';
import { cairoDay } from '../common/utils/cairo-time.js';
import { LeaveApplication } from './schemas/leave-application.schema.js';
import { countWorkingDays, type DateRange } from './policy/leave-calendar.js';
import {
  computeBalance,
  findBookingProblem,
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
    private readonly settings: CompanySettingsService,
    private readonly holidays: HolidaysService,
  ) {}

  /**
   * The statutory policy with the weekend days and public holidays of the
   * account's company.
   */
  async policyFor(email: string): Promise<LeavePolicy> {
    const [company, holidays] = await Promise.all([
      this.settings.forEmail(email),
      this.holidays.calendarFor(email),
    ]);

    return leavePolicyFrom(company, holidays);
  }

  async getBalance(
    employee: BookableEmployee,
    year: number = cairoDay().getUTCFullYear(),
  ) {
    const [leaves, policy] = await Promise.all([
      this.loadBooked(employee._id),
      this.policyFor(employee.email),
    ]);

    return computeBalance({
      joinDate: employee.joinDate,
      year,
      leaves,
      policy,
      today: cairoDay(),
    });
  }

  async assertCanBook(
    employee: BookableEmployee,
    request: LeaveRequestInput,
    excludeLeaveId?: string,
  ) {
    const [existing, policy] = await Promise.all([
      this.loadBooked(employee._id, excludeLeaveId),
      this.policyFor(employee.email),
    ]);
    const problem = findBookingProblem(request, {
      joinDate: employee.joinDate,
      existing,
      policy,
    });

    if (problem) throw new BadRequestException(problem);
  }

  workingDays(range: DateRange, policy: LeavePolicy) {
    return countWorkingDays(range, policy);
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
