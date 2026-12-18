import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuditModule } from '../audit/audit.module.js';
import { DocumentsModule } from '../documents/documents.module.js';
import { EmployeesModule } from '../employees/employees.module.js';
import { InngestModule } from '../inngest/inngest.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { WorkplacesModule } from '../workplaces/workplaces.module.js';
import { CompanySettingsModule } from '../company-settings/company-settings.module.js';
import { HolidaysModule } from '../holidays/holidays.module.js';
import { AbsenceModule } from './absence/absence.module.js';
import { AttendanceController } from './attendance.controller.js';
import { AttendanceService } from './attendance.service.js';
import { AttendanceCorrectionsController } from './corrections/attendance-corrections.controller.js';
import { AttendanceCorrectionsService } from './corrections/attendance-corrections.service.js';
import { AttendanceLocationService } from './location/attendance-location.service.js';
import {
  AttendanceCorrection,
  AttendanceCorrectionSchema,
} from './schemas/attendance-correction.schema.js';
import { Attendance, AttendanceSchema } from './schemas/attendance.schema.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Attendance.name, schema: AttendanceSchema },
      { name: AttendanceCorrection.name, schema: AttendanceCorrectionSchema },
    ]),
    EmployeesModule,
    DocumentsModule,
    AuditModule,
    InngestModule,
    WorkplacesModule,
    NotificationsModule,
    CompanySettingsModule,
    HolidaysModule,
    AbsenceModule,
  ],
  controllers: [AttendanceController, AttendanceCorrectionsController],
  providers: [
    AttendanceService,
    AttendanceLocationService,
    AttendanceCorrectionsService,
  ],
})
export class AttendanceModule {}
