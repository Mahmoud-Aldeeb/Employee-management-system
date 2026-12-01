import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { EmployeesModule } from '../employees/employees.module.js';
import { InngestModule } from '../inngest/inngest.module.js';
import { TeamCalendarController } from './calendar/team-calendar.controller.js';
import { TeamCalendarService } from './calendar/team-calendar.service.js';
import { LeaveApprovalsService } from './leave-approvals.service.js';
import { LeaveBalanceService } from './leave-balance.service.js';
import { LeaveController } from './leave.controller.js';
import { LeaveService } from './leave.service.js';
import { EGYPT_LEAVE_POLICY, LEAVE_POLICY } from './policy/leave-policy.js';
import {
  LeaveApplication,
  LeaveApplicationSchema,
} from './schemas/leave-application.schema.js';
import { NotificationsModule } from '../notifications/notifications.module.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: LeaveApplication.name, schema: LeaveApplicationSchema },
    ]),
    EmployeesModule,
    InngestModule,
    NotificationsModule,
  ],
  controllers: [LeaveController, TeamCalendarController],
  providers: [
    LeaveService,
    LeaveApprovalsService,
    LeaveBalanceService,
    TeamCalendarService,
    { provide: LEAVE_POLICY, useValue: EGYPT_LEAVE_POLICY },
  ],
  exports: [LeaveBalanceService],
})
export class LeaveModule {}
