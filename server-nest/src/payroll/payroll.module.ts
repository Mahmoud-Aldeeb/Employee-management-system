import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Attendance, AttendanceSchema } from '../attendance/schemas/attendance.schema.js';
import { AuditModule } from '../audit/audit.module.js';
import { CompanySettingsModule } from '../company-settings/company-settings.module.js';
import { EmployeesModule } from '../employees/employees.module.js';
import { Employee, EmployeeSchema } from '../employees/schemas/employee.schema.js';
import { HolidaysModule } from '../holidays/holidays.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { Payslip, PayslipSchema } from '../payslips/schemas/payslip.schema.js';
import { SalariesModule } from '../salaries/salaries.module.js';
import { PayrollController } from './payroll.controller.js';
import { PayrollService } from './payroll.service.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Employee.name, schema: EmployeeSchema },
      { name: Attendance.name, schema: AttendanceSchema },
      { name: Payslip.name, schema: PayslipSchema },
    ]),
    SalariesModule,
    EmployeesModule,
    CompanySettingsModule,
    HolidaysModule,
    AuditModule,
    NotificationsModule,
  ],
  controllers: [PayrollController],
  providers: [PayrollService],
  exports: [PayrollService],
})
export class PayrollModule {}
