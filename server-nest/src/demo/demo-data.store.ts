import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { ClientSession, Model } from 'mongoose';
import { AttendanceCorrection } from '../attendance/schemas/attendance-correction.schema.js';
import { Attendance } from '../attendance/schemas/attendance.schema.js';
import { PasswordToken } from '../auth/password-tokens/password-token.schema.js';
import { Employee } from '../employees/schemas/employee.schema.js';
import { LeaveApplication } from '../leave/schemas/leave-application.schema.js';
import { Payslip } from '../payslips/schemas/payslip.schema.js';
import { Salary } from '../salaries/schemas/salary.schema.js';
import { AuthSession } from '../sessions/schemas/auth-session.schema.js';
import { User } from '../users/schemas/user.schema.js';
import { Role } from '../common/enums/role.enum.js';
import type { DemoDataset } from './demo-dataset.js';
import { DEMO_EMAIL_PATTERN } from './demo.constants.js';
import { AuditLog } from '../audit/schemas/audit-log.schema.js';
import { Notification } from '../notifications/schemas/notification.schema.js';
import { Workplace } from '../workplaces/schemas/workplace.schema.js';
import { CompanySettings } from '../company-settings/schemas/company-settings.schema.js';
import { Holiday } from '../holidays/schemas/holiday.schema.js';
import { EmployeeDocument } from '../documents/schemas/employee-document.schema.js';

/**
 * Writes the sample data of the one company and takes it away again.
 *
 * The company has exactly one set of data: the employees, their shifts, leaves,
 * payslips and documents, the locations, the holidays and the history. A
 * rebuild replaces all of it. What it keeps is the accounts an admin signs in
 * with: every admin account, and the employee record one of them may be linked
 * to, so the owner never loses their own login to a rebuild.
 */
@Injectable()
export class DemoDataStore {
  constructor(
    @InjectModel(User.name) private readonly users: Model<User>,
    @InjectModel(Employee.name) private readonly employees: Model<Employee>,
    @InjectModel(Salary.name) private readonly salaries: Model<Salary>,
    @InjectModel(Attendance.name)
    private readonly attendance: Model<Attendance>,
    @InjectModel(AttendanceCorrection.name)
    private readonly corrections: Model<AttendanceCorrection>,
    @InjectModel(LeaveApplication.name)
    private readonly leaves: Model<LeaveApplication>,
    @InjectModel(Payslip.name) private readonly payslips: Model<Payslip>,
    @InjectModel(AuthSession.name)
    private readonly authSessions: Model<AuthSession>,
    @InjectModel(PasswordToken.name)
    private readonly passwordTokens: Model<PasswordToken>,
    @InjectModel(AuditLog.name) private readonly auditLogs: Model<AuditLog>,
    @InjectModel(Notification.name)
    private readonly notifications: Model<Notification>,
    @InjectModel(Workplace.name) private readonly workplaces: Model<Workplace>,
    @InjectModel(CompanySettings.name)
    private readonly companySettings: Model<CompanySettings>,
    @InjectModel(Holiday.name) private readonly holidays: Model<Holiday>,
    @InjectModel(EmployeeDocument.name)
    private readonly documents: Model<EmployeeDocument>,
  ) {}

  /**
   * Empties the demo company. It returns the files it could not delete itself,
   * because the rows go inside the transaction and the files on disk go after
   * it commits.
   */
  async clear(session: ClientSession): Promise<string[]> {
    // The seeded accounts are rebuilt from the sample data, so only the admin
    // accounts that are not seeded survive.
    const admins = await this.users
      .find({ role: Role.ADMIN, email: { $not: DEMO_EMAIL_PATTERN } })
      .select('_id email employeeId')
      .session(session)
      .lean()
      .exec();
    const keptUserIds = admins.map((admin) => admin._id);
    const keptEmails = admins.map((admin) => admin.email);
    const keptEmployeeIds = admins
      .map((admin) => admin.employeeId)
      .filter((id): id is NonNullable<typeof id> => Boolean(id));

    const employees = await this.employees
      .find({ _id: { $nin: keptEmployeeIds } })
      .select('_id')
      .session(session)
      .lean()
      .exec();
    const employeeIds = employees.map((employee) => employee._id);
    const ownedByEmployee = { employeeId: { $in: employeeIds } };

    // The documents of the demo employees go with them, rows now and files
    // after the transaction, so a rebuild leaves nothing behind on disk.
    const demoDocuments = await this.documents
      .find(ownedByEmployee)
      .select('storedName')
      .session(session)
      .lean()
      .exec();
    await this.documents.deleteMany(ownedByEmployee, { session });

    await this.attendance.deleteMany(ownedByEmployee, { session });
    await this.corrections.deleteMany(ownedByEmployee, { session });
    await this.leaves.deleteMany(ownedByEmployee, { session });
    await this.payslips.deleteMany(ownedByEmployee, { session });
    await this.salaries.deleteMany(ownedByEmployee, { session });
    await this.employees.deleteMany({ _id: { $in: employeeIds } }, { session });

    const goneUsers = await this.users
      .find({ _id: { $nin: keptUserIds } })
      .select('_id')
      .session(session)
      .lean()
      .exec();
    const goneUserIds = goneUsers.map((user) => user._id);

    await this.authSessions.deleteMany(
      { userId: { $nin: keptUserIds } },
      { session },
    );
    await this.passwordTokens.deleteMany(
      { userId: { $in: goneUserIds } },
      { session },
    );
    await this.users.deleteMany({ _id: { $in: goneUserIds } }, { session });

    // The history of the accounts that are about to be recreated goes with
    // them; what the owner's own admin account did stays.
    await this.auditLogs.deleteMany(
      { actorEmail: { $nin: keptEmails } },
      { session },
    );
    await this.notifications.deleteMany({}, { session });
    await this.workplaces.deleteMany({}, { session });
    await this.holidays.deleteMany({}, { session });
    await this.companySettings.deleteMany({}, { session });

    return demoDocuments.map((document) => document.storedName);
  }

  async insert(dataset: DemoDataset, session: ClientSession) {
    await this.users.insertMany(dataset.users, { session });
    await this.employees.insertMany(dataset.employees, { session });
    await this.salaries.insertMany(dataset.salaries, { session });
    await this.attendance.insertMany(dataset.attendance, { session });
    await this.corrections.insertMany(dataset.corrections, { session });
    await this.leaves.insertMany(dataset.leaves, { session });
    await this.payslips.insertMany(dataset.payslips, { session });
    await this.auditLogs.insertMany(dataset.auditLogs, { session });
    await this.notifications.insertMany(dataset.notifications, { session });
    await this.workplaces.insertMany(dataset.workplaces, { session });
    await this.companySettings.insertMany(dataset.companySettings, { session });
    await this.holidays.insertMany(dataset.holidays, { session });
  }
}
