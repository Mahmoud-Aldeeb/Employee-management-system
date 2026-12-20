import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuditModule } from '../audit/audit.module.js';
import { EmployeesModule } from '../employees/employees.module.js';
import { InngestModule } from '../inngest/inngest.module.js';
import { TeamCalendarController } from './calendar/team-calendar.controller.js';
import { TeamCalendarService } from './calendar/team-calendar.service.js';
import { LeaveApprovalsService } from './leave-approvals.service.js';
import { LeaveCancellationsService } from './leave-cancellations.service.js';
import { LeaveBalanceService } from './leave-balance.service.js';
import { LeaveController } from './leave.controller.js';
import { LeaveService } from './leave.service.js';
import {
  LeaveApplication,
  LeaveApplicationSchema,
} from './schemas/leave-application.schema.js';
import {
  LeaveAllowance,
  LeaveAllowanceSchema,
} from './schemas/leave-allowance.schema.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { CompanySettingsModule } from '../company-settings/company-settings.module.js';
import { HolidaysModule } from '../holidays/holidays.module.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: LeaveApplication.name, schema: LeaveApplicationSchema },
      { name: LeaveAllowance.name, schema: LeaveAllowanceSchema },
    ]),
    EmployeesModule,
    InngestModule,
    AuditModule,
    NotificationsModule,
    CompanySettingsModule,
    HolidaysModule,
  ],
  controllers: [LeaveController, TeamCalendarController],
  providers: [
    LeaveService,
    LeaveApprovalsService,
    LeaveCancellationsService,
    LeaveBalanceService,
    TeamCalendarService,
  ],
  exports: [LeaveBalanceService],
})
export class LeaveModule {}
