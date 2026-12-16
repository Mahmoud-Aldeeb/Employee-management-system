import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { AnyBulkWriteOperation, Model } from 'mongoose';
import { CompanySettingsService } from '../../company-settings/company-settings.service.js';
import { AttendanceStatus } from '../../common/enums/attendance-status.enum.js';
import { LeaveStatus } from '../../common/enums/leave-status.enum.js';
import { cairoDay } from '../../common/utils/cairo-time.js';
import { isDuplicateKeyError } from '../../common/utils/mongo-errors.js';
import { isDemoEmail } from '../../demo/demo.constants.js';
import { Employee } from '../../employees/schemas/employee.schema.js';
import { HolidaysService } from '../../holidays/holidays.service.js';
import { dayKey, startOfUtcDay } from '../../holidays/holidays.rules.js';
import { LeaveApplication } from '../../leave/schemas/leave-application.schema.js';
import {
  absenceReason,
  dayOffReason,
  type AbsenceReason,
  type WorkingDayRules,
} from './absence-rules.js';
import { Attendance } from '../schemas/attendance.schema.js';

export interface AbsenceRun {
  /** The day the run looked at, `YYYY-MM-DD`. */
  date: string;
  /** How many absences the run wrote. */
  marked: number;
  /** Why the whole day was left alone, when it was. */
  skipped: AbsenceReason | null;
}

/**
 * Writes the absences of a finished working day. Running it twice for the same
 * day writes nothing the second time: an existing attendance row, absence
 * included, always wins.
 */
@Injectable()
export class AbsenceService {
  private readonly logger = new Logger(AbsenceService.name);

  constructor(
    @InjectModel(Employee.name) private readonly employeeModel: Model<Employee>,
    @InjectModel(Attendance.name)
    private readonly attendanceModel: Model<Attendance>,
    @InjectModel(LeaveApplication.name)
    private readonly leaveModel: Model<LeaveApplication>,
    private readonly settings: CompanySettingsService,
    private readonly holidays: HolidaysService,
  ) {}

  /** Marks everyone who should have been at work on that day absent. */
  async markDay(day: Date): Promise<AbsenceRun> {
    const target = startOfUtcDay(day);

    // Only a day that is over can be judged.
    if (target.getTime() >= cairoDay().getTime()) {
      return { date: dayKey(target), marked: 0, skipped: null };
    }

    const [employees, records, leaves, realRules, demoRules] =
      await Promise.all([
        this.employeeModel
          .find({ isDeleted: { $ne: true } })
          .select('email employmentStatus joinDate isDeleted')
          .lean()
          .exec(),
        this.attendanceModel
          .find({ date: target })
          .select('employeeId')
          .lean()
          .exec(),
        this.leaveModel
          .find({
            status: LeaveStatus.APPROVED,
            startDate: { $lte: target },
            endDate: { $gte: target },
          })
          .select('employeeId')
          .lean()
          .exec(),
        this.rulesFor(false),
        this.rulesFor(true),
      ]);

    const attended = new Set(
      records.map((record) => String(record.employeeId)),
    );
    const onLeave = new Set(leaves.map((leave) => String(leave.employeeId)));

    const writes: AnyBulkWriteOperation<Attendance>[] = [];
    let marked = 0;
    const skipped = new Set<AbsenceReason>();

    for (const employee of employees) {
      const rules = isDemoEmail(employee.email) ? demoRules : realRules;
      const dayOff = dayOffReason(target, rules);
      if (dayOff) {
        skipped.add(dayOff);
        continue;
      }

      const reason = absenceReason(
        {
          employmentStatus: employee.employmentStatus,
          isDeleted: employee.isDeleted,
          joinedOn: employee.joinDate,
          onApprovedLeave: onLeave.has(String(employee._id)),
          hasAttendance: attended.has(String(employee._id)),
        },
        target,
      );
      if (reason) {
        skipped.add(reason);
        continue;
      }

      writes.push({
        updateOne: {
          filter: { employeeId: String(employee._id), date: target },
          update: {
            $setOnInsert: {
              employeeId: String(employee._id),
              date: target,
              checkIn: null,
              checkOut: null,
              status: AttendanceStatus.ABSENT,
              workingHours: null,
              dayType: null,
              autoClosed: false,
              corrected: false,
            },
          },
          upsert: true,
        },
      });
    }

    if (writes.length > 0) {
      try {
        const result = await this.attendanceModel.bulkWrite(writes, {
          ordered: false,
        });
        marked = result.upsertedCount;
      } catch (error) {
        const bulkError = error as {
          writeErrors?: unknown[];
          result?: { upsertedCount?: number };
        };
        if (
          !Array.isArray(bulkError.writeErrors) ||
          bulkError.writeErrors.length === 0 ||
          !bulkError.writeErrors.every(isDuplicateKeyError) ||
          bulkError.result == null
        ) {
          throw error;
        }
        marked = bulkError.result.upsertedCount ?? 0;
      }
    }

    if (marked > 0) {
      this.logger.log(`Marked ${marked} absent on ${dayKey(target)}`);
    }

    // A run that wrote nothing has one reason for it, worth reporting.
    const only = marked === 0 && skipped.size === 1 ? [...skipped][0] : null;

    return { date: dayKey(target), marked, skipped: only };
  }

  private async rulesFor(isDemo: boolean): Promise<WorkingDayRules> {
    const [settings, holidays] = await Promise.all([
      this.settings.get(isDemo),
      this.holidays.calendarForCompany(isDemo),
    ]);

    return {
      weekendDays: settings.weekendDays,
      holidays,
    };
  }
}
