import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import type { ClientSession, Connection, Model } from 'mongoose';
import { Attendance } from '../attendance/schemas/attendance.schema.js';
import { describeValues } from '../audit/audit-diff.js';
import { AuditService } from '../audit/audit.service.js';
import { AuditAction } from '../audit/audit.types.js';
import type { JwtPayload } from '../auth/strategies/jwt.strategy.js';
import { AttendanceStatus } from '../common/enums/attendance-status.enum.js';
import { isDuplicateKeyError } from '../common/utils/mongo-errors.js';
import { withTransaction } from '../common/utils/with-transaction.js';
import { isDemoEmail } from '../demo/demo.constants.js';
import { Employee } from '../employees/schemas/employee.schema.js';
import type { CreateHolidayDto } from './dto/create-holiday.dto.js';
import type { UpdateHolidayDto } from './dto/update-holiday.dto.js';
import {
  calendarFrom,
  dayKey,
  holidayChanges,
  holidayProblem,
  parseDayKey,
  tidyHolidayName,
  type HolidayCalendar,
  type HolidayLike,
} from './holidays.rules.js';
import { Holiday } from './schemas/holiday.schema.js';

export interface HolidayView {
  id: string;
  name: string;
  /** `YYYY-MM-DD`, so the browser never shifts the day. */
  date: string;
  repeatsYearly: boolean;
}

function toView(holiday: HolidayLike & { _id: unknown }): HolidayView {
  return {
    id: String(holiday._id),
    name: holiday.name,
    date: dayKey(holiday.date),
    repeatsYearly: holiday.repeatsYearly,
  };
}

@Injectable()
export class HolidaysService {
  constructor(
    @InjectModel(Holiday.name) private readonly holidayModel: Model<Holiday>,
    @InjectModel(Attendance.name)
    private readonly attendanceModel: Model<Attendance>,
    @InjectModel(Employee.name) private readonly employeeModel: Model<Employee>,
    @InjectConnection() private readonly connection: Connection,
    private readonly audit: AuditService,
  ) {}

  async list(viewer: JwtPayload): Promise<HolidayView[]> {
    const holidays = await this.forCompany(isDemoEmail(viewer.email));
    return holidays.map(toView);
  }

  /** The holidays of the company the given account belongs to. */
  async calendarFor(email: string): Promise<HolidayCalendar> {
    return this.calendarForCompany(isDemoEmail(email));
  }

  /** The holidays of the demo company or of the real one. */
  async calendarForCompany(isDemo: boolean): Promise<HolidayCalendar> {
    return calendarFrom(await this.forCompany(isDemo));
  }

  async create(dto: CreateHolidayDto, actor: JwtPayload) {
    const isDemo = isDemoEmail(actor.email);
    const draft = this.draft(dto);
    const problem = holidayProblem(draft, await this.forCompany(isDemo));
    if (problem) throw new BadRequestException(problem);

    try {
      const created = await withTransaction(
        this.connection,
        async (session) => {
          const [holiday] = await this.holidayModel.create(
            [{ ...draft, isDemo }],
            { session },
          );
          await this.audit.record(
            {
              action: AuditAction.HOLIDAY_CREATED,
              actor,
              targetId: holiday._id,
              targetLabel: holiday.name,
              changes: describeValues({
                name: draft.name,
                date: dayKey(draft.date),
                repeatsYearly: draft.repeatsYearly,
              }),
            },
            session,
          );
          await this.clearAbsencesOn(dayKey(draft.date), isDemo, session);
          return holiday;
        },
      );

      return { success: true, data: toView(created.toObject()) };
    } catch (error) {
      throw this.mapError(error);
    }
  }

  async update(id: string, dto: UpdateHolidayDto, actor: JwtPayload) {
    const isDemo = isDemoEmail(actor.email);
    const holiday = await this.findOwned(id, isDemo);
    const before: HolidayLike = {
      name: holiday.name,
      date: holiday.date,
      repeatsYearly: holiday.repeatsYearly,
    };
    const draft = this.draft(dto);
    const others = (await this.forCompany(isDemo)).filter(
      (other) => String((other as { _id: unknown })._id) !== String(id),
    );
    const problem = holidayProblem(draft, others);
    if (problem) throw new BadRequestException(problem);

    const changes = holidayChanges(before, draft);

    try {
      await withTransaction(this.connection, async (session) => {
        await this.holidayModel
          .updateOne({ _id: id }, { $set: draft }, { session })
          .exec();

        if (changes.length > 0) {
          await this.audit.record(
            {
              action: AuditAction.HOLIDAY_UPDATED,
              actor,
              targetId: holiday._id,
              targetLabel: draft.name,
              changes,
            },
            session,
          );
        }

        if (dayKey(before.date) !== dayKey(draft.date)) {
          await this.clearAbsencesOn(dayKey(draft.date), isDemo, session);
        }
      });
    } catch (error) {
      throw this.mapError(error);
    }

    return { success: true, data: { ...toView({ ...draft, _id: id }) } };
  }

  async remove(id: string, actor: JwtPayload) {
    const holiday = await this.findOwned(id, isDemoEmail(actor.email));

    await withTransaction(this.connection, async (session) => {
      await this.holidayModel.deleteOne({ _id: id }, { session }).exec();
      await this.audit.record(
        {
          action: AuditAction.HOLIDAY_DELETED,
          actor,
          targetId: holiday._id,
          targetLabel: holiday.name,
          changes: [],
        },
        session,
      );
    });

    return { success: true };
  }

  private draft(dto: CreateHolidayDto): HolidayLike {
    const date = parseDayKey(dto.date);
    if (!date) throw new BadRequestException('Choose a real holiday date');

    return {
      name: tidyHolidayName(dto.name),
      date,
      repeatsYearly: dto.repeatsYearly === true,
    };
  }

  /** Every holiday of the company, oldest day first. */
  private async forCompany(isDemo: boolean) {
    const holidays = await this.holidayModel
      .find({ isDemo })
      .sort({ date: 1 })
      .lean()
      .exec();

    return holidays as Array<HolidayLike & { _id: unknown }>;
  }

  private async findOwned(id: string, isDemo: boolean) {
    const holiday = await this.holidayModel.findOne({ _id: id, isDemo }).exec();
    if (!holiday) throw new NotFoundException('Holiday not found');
    return holiday;
  }

  /**
   * A day that becomes a holiday is not an absence any more, so the absence
   * rows already written for it go. Days someone actually worked keep theirs.
   */
  private async clearAbsencesOn(
    day: string,
    isDemo: boolean,
    session: ClientSession,
  ) {
    const employees = await this.employeeModel
      .find({ isDeleted: false })
      .select('_id email')
      .lean()
      .exec();
    const employeeIds = employees
      .filter((employee) => isDemoEmail(employee.email) === isDemo)
      .map((employee) => employee._id);

    if (employeeIds.length === 0) return;

    await this.attendanceModel
      .deleteMany(
        {
          employeeId: { $in: employeeIds },
          date: parseDayKey(day) ?? day,
          status: AttendanceStatus.ABSENT,
        },
        { session },
      )
      .exec();
  }

  private mapError(error: unknown) {
    return isDuplicateKeyError(error)
      ? new BadRequestException('A holiday is already saved for that day')
      : error;
  }
}
