import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import { AbsenceService } from '../attendance/absence/absence.service.js';
import { dayTypeFor, hoursBetween } from '../attendance/attendance-rules.js';
import { cairoInstant } from '../attendance/corrections/correction-rules.js';
import { Attendance } from '../attendance/schemas/attendance.schema.js';
import { lateAfterMinutes } from '../company-settings/company-settings.rules.js';
import { CompanySettingsService } from '../company-settings/company-settings.service.js';
import { EmploymentStatus } from '../common/enums/employment-status.enum.js';
import { LeaveStatus } from '../common/enums/leave-status.enum.js';
import {
  cairoDay,
  cairoMinutesOfDay,
  formatCairoTime,
} from '../common/utils/cairo-time.js';
import { DemoService } from '../demo/demo.service.js';
import { fullName } from '../employees/employee-name.js';
import { Employee } from '../employees/schemas/employee.schema.js';
import { LeaveApplication } from '../leave/schemas/leave-application.schema.js';
import {
  attendanceReminderEmail,
  checkOutReminderEmail,
} from '../mail/email-templates.js';
import { MailService } from '../mail/mail.service.js';
import {
  absenceReminderContent,
  autoCheckOutContent,
  leaveReminderContent,
} from '../notifications/notification-content.js';
import { NotificationPublisher } from '../notifications/notification-publisher.service.js';
import { HeartbeatsService } from '../system-status/heartbeats.service.js';
import { InngestService } from './inngest.service.js';
import { AccountFunctions } from './account-functions.service.js';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

@Injectable()
export class InngestFunctionsService {
  constructor(
    @InjectModel(Employee.name) private readonly employeeModel: Model<Employee>,
    @InjectModel(Attendance.name)
    private readonly attendanceModel: Model<Attendance>,
    @InjectModel(LeaveApplication.name)
    private readonly leaveModel: Model<LeaveApplication>,
    private readonly inngest: InngestService,
    private readonly mail: MailService,
    private readonly demo: DemoService,
    private readonly notifications: NotificationPublisher,
    private readonly account: AccountFunctions,
    private readonly settings: CompanySettingsService,
    private readonly absence: AbsenceService,
    private readonly heartbeats: HeartbeatsService,
  ) {}

  getFunctions() {
    return [
      this.autoCheckOut(),
      this.leaveApplicationReminder(),
      this.attendanceReminderCron(),
      this.absenceMarkingCron(),
      this.nightlyRebuild(),
      ...this.account.getFunctions(),
    ];
  }

  private autoCheckOut() {
    return this.inngest.client.createFunction(
      { id: 'auto-check-out', triggers: [{ event: 'employee/check-out' }] },
      async ({ event, step }) => {
        const { employeeId, attendanceId } = event.data as {
          employeeId: string;
          attendanceId: string;
        };

        await step.sleep('wait-9-hours', '9h');

        const reminderSent = await step.run(
          'send-check-out-reminder',
          async () => {
            const attendance = await this.attendanceModel
              .findById(attendanceId)
              .lean()
              .exec();
            if (!attendance || attendance.checkOut || !attendance.checkIn)
              return false;

            const employee = await this.employeeModel
              .findById(employeeId)
              .lean()
              .exec();
            if (!employee) return false;

            const { subject, html } = checkOutReminderEmail({
              firstName: employee.firstName,
              department: employee.department ?? 'No Department',
              checkInTime: formatCairoTime(attendance.checkIn),
            });
            await this.mail.send({
              to: employee.email,
              subject,
              html,
              kind: 'reminder',
            });
            return true;
          },
        );

        if (!reminderSent) return { reminderSent: false };

        await step.sleep('wait-1-hour', '1h');

        const closed = await step.run('auto-check-out', async () => {
          const attendance = await this.attendanceModel
            .findById(attendanceId)
            .exec();
          if (!attendance || attendance.checkOut || !attendance.checkIn)
            return false;

          const employee = await this.employeeModel
            .findById(employeeId)
            .select('email')
            .lean()
            .exec();
          if (!employee) return false;

          const { workdayEnd } = await this.settings.get();
          const checkOut = cairoInstant(attendance.date, workdayEnd);
          // A check-in at or after the workday end leaves no check-out to
          // write, so the day stays open for the employee to correct.
          if (checkOut.getTime() <= attendance.checkIn.getTime()) return false;

          const workingHours = hoursBetween(attendance.checkIn, checkOut);
          attendance.checkOut = checkOut;
          attendance.workingHours = workingHours;
          attendance.dayType = dayTypeFor(workingHours);
          // The status stays the one the check-in set, as a manual check-out
          // leaves it.
          attendance.autoClosed = true;
          await attendance.save();
          return true;
        });

        if (closed) {
          await step.run('notify-auto-check-out', async () => {
            const employee = await this.employeeModel
              .findById(employeeId)
              .select('userId')
              .lean()
              .exec();
            if (!employee) return;

            await this.notifications.notify(
              [employee.userId],
              autoCheckOutContent(),
            );
          });
        }

        return { reminderSent: true, closed };
      },
    );
  }

  private leaveApplicationReminder() {
    return this.inngest.client.createFunction(
      {
        id: 'leave-application-reminder',
        triggers: [{ event: 'leave/pending' }],
      },
      async ({ event, step }) => {
        const { leaveApplicationId } = event.data as {
          leaveApplicationId: string;
        };

        await step.sleep('wait-24-hours', '24h');

        const pending = await step.run('load-pending-leave', async () => {
          const leave = await this.leaveModel
            .findById(leaveApplicationId)
            .lean()
            .exec();
          if (
            !leave ||
            leave.status !== LeaveStatus.PENDING ||
            !leave.currentApproverId
          ) {
            return null;
          }

          const [employee, approver] = await Promise.all([
            this.employeeModel.findById(leave.employeeId).lean().exec(),
            this.employeeModel
              .findById(leave.currentApproverId)
              .select('userId')
              .lean()
              .exec(),
          ]);
          if (!approver) return null;

          return {
            employeeName: employee ? fullName(employee) : 'An employee',
            approverUserId: String(approver.userId),
          };
        });

        if (!pending) return;

        await step.run('notify-approver', () =>
          this.notifications.notify(
            [pending.approverUserId],
            leaveReminderContent(pending.employeeName),
          ),
        );
      },
    );
  }

  private attendanceReminderCron() {
    return this.inngest.client.createFunction(
      {
        id: 'attendance-reminder-cron',
        triggers: [{ cron: 'TZ=Africa/Cairo 30 11 * * *' }],
      },
      async ({ step }) => {
        const absent = await step.run('find-absent-employees', async () => {
          const today = cairoDay();
          const settings = await this.settings.get();

          // Nobody is absent on a weekend, or before the workday has started.
          if (settings.weekendDays.includes(today.getUTCDay())) return [];
          if (cairoMinutesOfDay() < lateAfterMinutes(settings)) return [];

          const [employees, leaves, attendances] = await Promise.all([
            this.employeeModel
              .find({
                isDeleted: false,
                employmentStatus: EmploymentStatus.ACTIVE,
              })
              .lean()
              .exec(),
            this.leaveModel
              .find({
                status: LeaveStatus.APPROVED,
                startDate: { $lte: today },
                endDate: { $gte: today },
              })
              .lean()
              .exec(),
            this.attendanceModel
              .find({ date: today, checkIn: { $ne: null } })
              .lean()
              .exec(),
          ]);

          const unavailable = new Set([
            ...leaves.map((leave) => String(leave.employeeId)),
            ...attendances.map((attendance) => String(attendance.employeeId)),
          ]);

          return employees
            .filter((employee) => !unavailable.has(String(employee._id)))
            .map((employee) => ({
              userId: String(employee.userId),
              firstName: employee.firstName,
              email: employee.email,
              department: employee.department ?? 'No Department',
            }));
        });

        if (absent.length > 0) {
          await step.run('notify-absent-employees', () =>
            this.notifications.notify(
              absent.map((employee) => employee.userId),
              absenceReminderContent(),
            ),
          );

          await step.run('send-reminder-emails', async () => {
            await Promise.allSettled(
              absent.map((employee) => {
                const { subject, html } = attendanceReminderEmail({
                  firstName: employee.firstName,
                  department: employee.department,
                });
                return this.mail.send({
                  to: employee.email,
                  subject,
                  html,
                  kind: 'reminder',
                });
              }),
            );
          });
        }

        await step.run('record-heartbeat', () =>
          this.heartbeats.record(
            'attendance-reminder-cron',
            'ok',
            `Reminded ${absent.length} employees`,
          ),
        );

        return { absent: absent.length };
      },
    );
  }

  /**
   * Writes yesterday's absences once the day is over. A weekend, a public
   * holiday or a day someone worked or took off writes nothing.
   */
  private absenceMarkingCron() {
    return this.inngest.client.createFunction(
      {
        id: 'absence-marking-cron',
        triggers: [{ cron: 'TZ=Africa/Cairo 10 0 * * *' }],
      },
      async ({ step }) => {
        const yesterday = new Date(cairoDay().getTime() - DAY_MS);
        const marked = await step.run('mark-yesterday-absent', () =>
          this.absence.markDay(yesterday),
        );
        await step.run('record-heartbeat', () =>
          this.heartbeats.record(
            'absence-marking-cron',
            'ok',
            `Marked ${yesterday.toISOString().slice(0, 10)}`,
          ),
        );
        return marked;
      },
    );
  }

  /**
   * Puts the company's sample data back every night, dated from the new day, so
   * a visitor always finds today's shifts and this month's payslips.
   */
  private nightlyRebuild() {
    return this.inngest.client.createFunction(
      { id: 'demo-reset', triggers: [{ cron: 'TZ=Africa/Cairo 0 3 * * *' }] },
      async ({ step }) => {
        if (!this.demo.isEnabled()) {
          await step.run('record-heartbeat', () =>
            this.heartbeats.record('demo-reset', 'skipped', 'Demo mode is off'),
          );
          return { skipped: true };
        }

        const summary = await step.run('rebuild-company-data', () =>
          this.demo.rebuild(),
        );
        await step.run('record-heartbeat', () =>
          this.heartbeats.record('demo-reset', 'ok', 'Company data rebuilt'),
        );
        return { skipped: false, ...summary };
      },
    );
  }
}
