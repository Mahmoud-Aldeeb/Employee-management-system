import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { CompanySettingsModule } from '../../company-settings/company-settings.module.js';
import {
  Employee,
  EmployeeSchema,
} from '../../employees/schemas/employee.schema.js';
import { HolidaysModule } from '../../holidays/holidays.module.js';
import {
  LeaveApplication,
  LeaveApplicationSchema,
} from '../../leave/schemas/leave-application.schema.js';
import { AbsenceService } from './absence.service.js';
import { Attendance, AttendanceSchema } from '../schemas/attendance.schema.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Employee.name, schema: EmployeeSchema },
      { name: Attendance.name, schema: AttendanceSchema },
      { name: LeaveApplication.name, schema: LeaveApplicationSchema },
    ]),
    CompanySettingsModule,
    HolidaysModule,
  ],
  providers: [AbsenceService],
  exports: [AbsenceService],
})
export class AbsenceModule {}
