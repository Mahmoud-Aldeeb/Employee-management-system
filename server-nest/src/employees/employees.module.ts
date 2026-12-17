import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { UsersModule } from '../users/users.module.js';
import { User, UserSchema } from '../users/schemas/user.schema.js';
import { EmployeesController } from './employees.controller.js';
import { EmployeesService } from './employees.service.js';
import { Employee, EmployeeSchema } from './schemas/employee.schema.js';
import { EmployeesImportController } from './import/employees-import.controller.js';
import { EmployeesImportService } from './import/employees-import.service.js';
import {
  ImportBatch,
  ImportBatchSchema,
} from './import/schemas/import-batch.schema.js';
import { SalariesModule } from '../salaries/salaries.module.js';
import { SessionsModule } from '../sessions/sessions.module.js';
import { AuditModule } from '../audit/audit.module.js';
import { InngestClientModule } from '../inngest/inngest-client.module.js';
import { CompanySettingsModule } from '../company-settings/company-settings.module.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Employee.name, schema: EmployeeSchema },
      { name: ImportBatch.name, schema: ImportBatchSchema },
      { name: User.name, schema: UserSchema },
    ]),
    UsersModule,
    SalariesModule,
    SessionsModule,
    AuditModule,
    InngestClientModule,
    CompanySettingsModule,
  ],
  controllers: [EmployeesController, EmployeesImportController],
  providers: [EmployeesService, EmployeesImportService],
  exports: [EmployeesService],
})
export class EmployeesModule {}
