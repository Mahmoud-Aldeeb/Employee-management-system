import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuditLog, AuditLogSchema } from '../audit/schemas/audit-log.schema.js';
import {
  CompanySettings,
  CompanySettingsSchema,
} from '../company-settings/schemas/company-settings.schema.js';
import { Holiday, HolidaySchema } from '../holidays/schemas/holiday.schema.js';
import {
  Workplace,
  WorkplaceSchema,
} from '../workplaces/schemas/workplace.schema.js';
import { Salary, SalarySchema } from '../salaries/schemas/salary.schema.js';
import { OneCompanyMigration } from './one-company.migration.js';
import { SalaryComponentsMigration } from './salary-components.migration.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: CompanySettings.name, schema: CompanySettingsSchema },
      { name: Workplace.name, schema: WorkplaceSchema },
      { name: Holiday.name, schema: HolidaySchema },
      { name: AuditLog.name, schema: AuditLogSchema },
      { name: Salary.name, schema: SalarySchema },
    ]),
  ],
  providers: [OneCompanyMigration, SalaryComponentsMigration],
})
export class MaintenanceModule {}
