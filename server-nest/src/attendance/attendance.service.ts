import {
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model, Types } from 'mongoose';
import { cairoDay } from '../common/utils/cairo-time.js';
import { AttendanceStatus } from '../common/enums/attendance-status.enum.js';
import { ClockDirection } from '../common/enums/clock-direction.enum.js';
import { LocationFlag } from '../common/enums/location-flag.enum.js';
import { lateAfterMinutes } from '../company-settings/company-settings.rules.js';
import { CompanySettingsService } from '../company-settings/company-settings.service.js';
import { isDuplicateKeyError } from '../common/utils/mongo-errors.js';
import { isHolidayDay } from '../holidays/holidays.rules.js';
import { HolidaysService } from '../holidays/holidays.service.js';
import { EmployeesService } from '../employees/employees.service.js';
import { InngestService } from '../inngest/inngest.service.js';
import type { LocationSampleDto } from './dto/clock.dto.js';
import { flagForReading, type PreviousReading } from './geo/location-flag.js';
import { AttendanceLocationService } from './location/attendance-location.service.js';
import { dayTypeFor, hoursBetween, statusFor } from './attendance-rules.js';
import { Attendance, type LocationProof } from './schemas/attendance.schema.js';

function readingFrom(
  proof: LocationProof | null,
  at: Date | null,
): PreviousReading | null {
  if (!proof || !at) return null;
  if (typeof proof.latitude !== 'number') return null;
  if (typeof proof.longitude !== 'number') return null;

  return { latitude: proof.latitude, longitude: proof.longitude, at };
}

@Injectable()
export class AttendanceService {
  private readonly logger = new Logger(AttendanceService.name);
  constructor(
    @InjectModel(Attendance.name)
    private readonly attendanceModel: Model<Attendance>,
    private readonly employees: EmployeesService,
    private readonly inngest: InngestService,
    private readonly location: AttendanceLocationService,
    private readonly settings: CompanySettingsService,
    private readonly holidays: HolidaysService,
  ) {}

  async clockInOut(
    userId: string,
    direction: ClockDirection,
    sample?: LocationSampleDto,
  ) {
    const employee = await this.employees.findByUserId(userId);
    if (!employee) throw new NotFoundException('Employee not found');
    if (employee.isDeleted) {
      throw new ForbiddenException(
        'Your account is deactivated. You cannot check in/out.',
      );
    }

    const now = new Date();
    const date = cairoDay(now);
    const existing = await this.attendanceModel
      .findOne({ employeeId: employee._id, date })
      .exec();

    if (direction === ClockDirection.CHECK_IN) {
      // A clock in that is sent again (the first answer never came back) must
      // leave the day as it is instead of closing it.
      if (existing) {
        return { success: true, type: 'CHECK_IN', data: existing };
      }

      const [company, holidays] = await Promise.all([
        this.settings.forEmail(employee.email),
        this.holidays.calendarFor(employee.email),
      ]);
      const proof = await this.location.verifyCheckIn(employee, sample, now);
      const flag =
        proof && sample
          ? flagForReading(
              sample,
              await this.lastReading(employee._id, date),
              now,
            )
          : null;
      const attendance = await this.createCheckIn(
        employee._id,
        date,
        now,
        proof,
        flag,
        lateAfterMinutes(company),
        isHolidayDay(holidays, date),
      );
      await this.scheduleAutoCheckOut(
        String(employee._id),
        String(attendance._id),
      );
      return { success: true, type: 'CHECK_IN', data: attendance };
    }

    if (!existing?.checkIn) {
      throw new ConflictException('You have not clocked in today');
    }

    // The same retry on the way out: the day is closed already, keep it.
    if (existing.checkOut) {
      return { success: true, type: 'CHECK_OUT', data: existing };
    }

    const workingHours = hoursBetween(existing.checkIn, now);
    existing.checkOut = now;
    existing.workingHours = workingHours;
    existing.dayType = dayTypeFor(workingHours);
    existing.checkOutLocation = await this.location.proofForCheckOut(
      employee,
      sample,
      now,
    );
    if (existing.checkOutLocation && sample) {
      const flag = flagForReading(
        sample,
        readingFrom(existing.checkInLocation, existing.checkIn),
        now,
      );
      // The first flag of the day stays: one reason is enough to review it.
      existing.locationFlag = existing.locationFlag ?? flag;
    }
    await existing.save();

    return { success: true, type: 'CHECK_OUT', data: existing };
  }

  async getPolicy(userId: string) {
    const employee = await this.employees.findByUserId(userId);
    if (!employee) throw new NotFoundException('Employee not found');

    const policy = await this.location.policyFor(employee);
    return {
      locationRequired: policy.required,
      workplaces: policy.workplaces.map(({ name, radiusMeters }) => ({
        name,
        radiusMeters,
      })),
    };
  }

  async getHistory(userId: string, limit: number) {
    const employee = await this.employees.findByUserId(userId);
    if (!employee) throw new NotFoundException('Employee not found');

    const history = await this.attendanceModel
      .find({ employeeId: employee._id })
      .sort({ date: -1 })
      .limit(limit)
      .exec();

    return { data: history, employee: { isDeleted: employee.isDeleted } };
  }

  private async createCheckIn(
    employeeId: Types.ObjectId,
    date: Date,
    now: Date,
    proof: LocationProof | null,
    flag: LocationFlag | null,
    lateAfter: number,
    holiday: boolean,
  ) {
    try {
      return await this.attendanceModel.create({
        employeeId,
        date,
        checkIn: now,
        // Nobody is late for a day the company does not work.
        status: holiday ? AttendanceStatus.PRESENT : statusFor(now, lateAfter),
        checkInLocation: proof,
        locationFlag: flag,
      });
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        throw new ConflictException('Attendance already recorded for today');
      }
      throw error;
    }
  }

  /** The latest recorded reading before the given day, used to spot impossible travel. */
  private async lastReading(
    employeeId: Types.ObjectId,
    before: Date,
  ): Promise<PreviousReading | null> {
    const previous = await this.attendanceModel
      .findOne({ employeeId, date: { $lt: before } })
      .sort({ date: -1 })
      .exec();
    if (!previous) return null;

    return readingFrom(
      previous.checkOutLocation ?? previous.checkInLocation,
      previous.checkOut ?? previous.checkIn,
    );
  }

  private async scheduleAutoCheckOut(employeeId: string, attendanceId: string) {
    try {
      await this.inngest.send('employee/check-out', {
        employeeId,
        attendanceId,
      });
    } catch (error) {
      this.logger.warn(`Failed to schedule auto check-out: ${String(error)}`);
    }
  }
}
