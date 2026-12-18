import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import bcrypt from 'bcrypt';
import { randomBytes } from 'crypto';
import type { ClientSession, Connection, Model, Types } from 'mongoose';
import { describeValues, diffFields } from '../audit/audit-diff.js';
import { AuditService } from '../audit/audit.service.js';
import { hasPermission } from '../auth/admin-access.js';
import { findDepartment } from '../company-settings/company-settings.rules.js';
import { CompanySettingsService } from '../company-settings/company-settings.service.js';
import { AdminPermission } from '../common/enums/admin-permission.enum.js';
import {
  AuditAction,
  type AuditChange,
  type AuditEvent,
} from '../audit/audit.types.js';
import type { JwtPayload } from '../auth/strategies/jwt.strategy.js';
import { EmploymentStatus } from '../common/enums/employment-status.enum.js';
import { allOf, type MongoFilter } from '../common/pagination/mongo-filter.js';
import {
  createdAtOf,
  cursorClause,
  pageSort,
  slicePage,
} from '../common/pagination/cursor.js';
import { searchClause } from '../common/pagination/search.js';
import { Role } from '../common/enums/role.enum.js';
import { withTransaction } from '../common/utils/with-transaction.js';
import { isDemoEmail } from '../demo/demo.constants.js';
import { InngestService } from '../inngest/inngest.service.js';
import {
  SalariesService,
  toSalaryView,
  type SalaryAmounts,
  type SalaryView,
} from '../salaries/salaries.service.js';
import {
  componentProblem,
  componentsFromTotals,
  describeComponent,
  normalizeComponents,
  type SalaryComponent,
} from '../salaries/salary-components.js';
import { SessionsService } from '../sessions/sessions.service.js';
import { UsersService } from '../users/users.service.js';
import { CreateEmployeeDto } from './dto/create-employee.dto.js';
import { ListEmployeesQueryDto } from './dto/list-employees-query.dto.js';
import { UpdateEmployeeDto } from './dto/update-employee.dto.js';
import { DEMO_EMAIL_PATTERN } from '../demo/demo.constants.js';
import { isDeactivated } from './deactivation-rules.js';
import { fullName } from './employee-name.js';
import {
  findHierarchyProblem,
  MAX_MANAGER_LEVELS,
  type ManagerLinks,
  type ManagerRef,
} from './manager-hierarchy.js';
import { Employee, type EmployeeDocument } from './schemas/employee.schema.js';
import {
  nextStaffNumber,
  sameStaffNumber,
  staffNumberProblem,
} from './staff-number.js';

const EMPLOYEE_AUDIT_FIELDS = [
  'staffNumber',
  'firstName',
  'lastName',
  'email',
  'phone',
  'position',
  'department',
  'joinDate',
  'employmentStatus',
  'canCheckInAnywhere',
] as const;

const EMPLOYEE_SEARCH_FIELDS = [
  'firstName',
  'lastName',
  'email',
  'position',
  'department',
  'staffNumber',
] as const;

const NAME_SEARCH_FIELDS = ['firstName', 'lastName', 'staffNumber'] as const;
const NAME_MATCH_LIMIT = 1000;
const DIRECTORY_LIMIT = 5000;

export type InviteStatus = 'NOT_REQUIRED' | 'QUEUED' | 'FAILED';

interface PopulatedUser {
  email: string;
  role: Role;
  invitedAt: Date | null;
}

export interface ImportedEmployee {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  position: string;
  department: string;
  /** `yyyy-mm-dd` */
  joinDate: string;
  basicSalary: number;
  managerEmail: string;
  /** The employee id of a manager already on the payroll. */
  managerId: string | null;
  /** The manager's name, for the audit entry. */
  managerName: string | null;
  /** The number the sheet typed, or nothing to take the next one. */
  staffNumber?: string;
}

export interface ImportedEmployeeResult {
  employeeId: string;
  userId: string;
  email: string;
}

interface EmployeeFields {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  position: string;
  joinDate: string;
  bio?: string;
  canCheckInAnywhere?: boolean;
}

interface InsertEmployeeInput {
  session: ClientSession;
  actor: JwtPayload;
  fields: EmployeeFields;
  role: Role;
  passwordHash: string;
  invited: boolean;
  managerId: string | null;
  managerName?: string;
  department: string;
  salary: SalaryAmounts;
  /** A number typed by the admin or read from a sheet; the next one otherwise. */
  staffNumber?: string;
}

interface UpdateAuditInput {
  employeeChanges: object;
  salaryChanges: Partial<SalaryAmounts>;
  role?: Role;
  passwordChanged: boolean;
  managerId?: string | null;
}

@Injectable()
export class EmployeesService {
  private readonly logger = new Logger(EmployeesService.name);

  constructor(
    @InjectModel(Employee.name) private readonly employeeModel: Model<Employee>,
    @InjectConnection() private readonly connection: Connection,
    private readonly config: ConfigService,
    private readonly users: UsersService,
    private readonly salaries: SalariesService,
    private readonly sessions: SessionsService,
    private readonly audit: AuditService,
    private readonly inngest: InngestService,
    private readonly settings: CompanySettingsService,
  ) {}

  async findPage(query: ListEmployeesQueryDto, actor: JwtPayload) {
    const canViewSalaries = hasPermission(actor, AdminPermission.VIEW_SALARIES);
    if (query.department) await this.assertKnownDepartment(query.department);
    const scope = allOf(
      query.department ? { department: query.department } : null,
      searchClause(query.search, EMPLOYEE_SEARCH_FIELDS),
    );

    const [found, total] = await Promise.all([
      this.employeeModel
        .find(allOf(scope, cursorClause('createdAt', query.cursor)))
        .sort(pageSort('createdAt'))
        .limit(query.limit + 1)
        .populate<{ userId: PopulatedUser | null }>(
          'userId',
          'email role invitedAt',
        )
        .lean()
        .exec(),
      query.cursor
        ? Promise.resolve(undefined)
        : this.employeeModel.countDocuments(scope).exec(),
    ]);
    const { rows, nextCursor } = slicePage(found, query.limit, createdAtOf);

    const staffNumbers = await this.ensureStaffNumbers(rows);
    const salaries = canViewSalaries
      ? await this.salaries.mapForEmployees(
          rows.map((employee) => employee._id),
        )
      : null;
    const managerNames = await this.managerNames(
      rows.map((employee) => employee.managerId),
    );

    const data = rows.map((employee) => {
      const salary = salaries?.get(String(employee._id)) ?? toSalaryView(null);
      const managerId = employee.managerId ? String(employee.managerId) : null;

      return {
        ...employee,
        staffNumber: staffNumbers.get(String(employee._id)) ?? '',
        id: String(employee._id),
        managerId,
        managerName: managerId ? (managerNames.get(managerId) ?? null) : null,
        ...(canViewSalaries
          ? {
              basicSalary: salary.basicSalary,
              components: salary.components,
              allowances: salary.allowances,
              deductions: salary.deductions,
            }
          : {}),
        user: employee.userId
          ? {
              email: employee.userId.email,
              role: employee.userId.role,
              invitedAt: employee.userId.invitedAt ?? null,
            }
          : null,
      };
    });

    return { data, nextCursor, ...(total === undefined ? {} : { total }) };
  }

  /**
   * The number of one employee, given on the spot when the record predates the
   * numbering. Two requests that arrive together cannot disagree: only the one
   * whose update still finds the field empty keeps its number, and the loser
   * reads the winner's. A refusal from the unique index is never passed on.
   */
  async ensureStaffNumber(employeeId: string): Promise<string> {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const given = await withTransaction(this.connection, async (session) => {
          const next = await nextStaffNumber(this.connection, session);
          const result = await this.employeeModel
            .updateOne(
              { _id: employeeId, staffNumber: { $exists: false } },
              { $set: { staffNumber: next } },
              { session },
            )
            .exec();
          return result.modifiedCount > 0 ? next : null;
        });
        if (given) return given;
      } catch (error) {
        this.logger.warn(
          `Could not give ${employeeId} a staff number: ${String(error)}`,
        );
      }

      const current = await this.employeeModel
        .findById(employeeId)
        .select('staffNumber')
        .lean()
        .exec();
      if (current?.staffNumber) return current.staffNumber;
    }

    return '';
  }

  /** Every employee whose address belongs to the demo's reserved domain. */
  async demoEmployeeIds(): Promise<Types.ObjectId[]> {
    const rows = await this.employeeModel
      .find({ email: DEMO_EMAIL_PATTERN })
      .select('_id')
      .lean()
      .exec();
    return rows.map((row) => row._id);
  }

  /** The same, for a page of records read together. */
  async ensureStaffNumbers(
    records: readonly { _id: unknown; staffNumber?: string }[],
  ): Promise<Map<string, string>> {
    const numbers = new Map<string, string>();
    for (const record of records) {
      const id = String(record._id);
      numbers.set(
        id,
        record.staffNumber ?? (await this.ensureStaffNumber(id)),
      );
    }
    return numbers;
  }

  async directory() {
    const employees = await this.employeeModel
      .find({})
      .select(
        'firstName lastName position department managerId employmentStatus isDeleted userId',
      )
      .populate<{ userId: { role: Role } | null }>('userId', 'role')
      .sort({ firstName: 1, lastName: 1 })
      .limit(DIRECTORY_LIMIT)
      .lean()
      .exec();

    return {
      data: employees.map((employee) => ({
        id: String(employee._id),
        firstName: employee.firstName,
        lastName: employee.lastName,
        position: employee.position,
        department: employee.department ?? null,
        managerId: employee.managerId ? String(employee.managerId) : null,
        employmentStatus: employee.employmentStatus,
        isDeleted: employee.isDeleted === true,
        role: employee.userId?.role ?? null,
      })),
    };
  }

  async salaryOf(id: string) {
    const employee = await this.employeeModel
      .findById(id)
      .select('_id')
      .lean()
      .exec();
    if (!employee) throw new NotFoundException('Employee not found');

    return this.salaries.getForEmployee(employee._id);
  }

  /** Ids of every employee record of the company. */
  async allIds() {
    const employees = await this.employeeModel
      .find({})
      .select('_id')
      .lean()
      .exec();

    return employees.map((employee) => employee._id);
  }

  async findIdsByName(term: string): Promise<Types.ObjectId[]> {
    const clause: MongoFilter | null = searchClause(term, NAME_SEARCH_FIELDS);
    if (!clause) return [];

    const matches = await this.employeeModel
      .find(allOf(clause))
      .select('_id')
      .limit(NAME_MATCH_LIMIT)
      .lean()
      .exec();

    return matches.map((employee) => employee._id);
  }

  async findByUserId(userId: string) {
    const own = await this.employeeModel.findOne({ userId }).exec();
    if (own) return own;

    // An admin account can be linked to an employee record that keeps its own
    // login, so an HR staff member is also a normal employee.
    const user = await this.users.findById(userId);
    if (!user?.employeeId) return null;

    return this.employeeModel.findOne({ _id: user.employeeId }).exec();
  }

  accessSummaries(userIds: string[], employeeIds: string[]) {
    const clauses = [];
    if (userIds.length > 0) clauses.push({ userId: { $in: userIds } });
    if (employeeIds.length > 0) clauses.push({ _id: { $in: employeeIds } });
    if (clauses.length === 0) return Promise.resolve([]);

    return this.employeeModel
      .find(allOf({ $or: clauses }))
      .select('userId firstName lastName position department isDeleted')
      .lean()
      .exec();
  }

  findById(id: string) {
    return this.employeeModel.findById(id).exec();
  }

  async findActiveIdsByDepartment(department: string) {
    const employees = await this.employeeModel
      .find({
        department,
        isDeleted: { $ne: true },
      })
      .select('_id')
      .lean()
      .exec();

    return employees.map((employee) => employee._id);
  }

  async create(dto: CreateEmployeeDto, actor: JwtPayload) {
    const invited = dto.password === undefined;
    if (invited && isDemoEmail(actor.email)) {
      throw new BadRequestException(
        'The demo accounts cannot invite people. Set a password instead.',
      );
    }

    const hashed = await bcrypt.hash(
      dto.password ?? randomBytes(32).toString('hex'),
      10,
    );
    const role = dto.role ?? Role.EMPLOYEE;
    if (role === Role.ADMIN) this.assertCanManageAdminAccess(actor);
    const salary = this.salaryFrom(dto);
    // A form that may not show salaries still sends the fields, empty. That is
    // not a salary write; a figure in any of them is.
    if (hasSalaryFigures(salary)) {
      this.assertCanEditSalaries(actor);
    }

    const managerId = dto.managerId ?? null;
    if (managerId) await this.assertValidManager(null, managerId);
    const managerName = managerId
      ? (await this.managerNames([managerId])).get(managerId)
      : undefined;
    const department = await this.departmentFor(dto.department);

    const typedNumber = await this.typedStaffNumber(dto.staffNumber);
    let employee: EmployeeDocument;
    let attempts = 0;
    for (;;) {
      try {
        employee = await withTransaction(this.connection, (session) =>
          this.insertEmployee({
            session,
            actor,
            fields: dto,
            role,
            passwordHash: hashed,
            invited,
            managerId,
            managerName,
            department,
            salary,
            staffNumber: typedNumber,
          }),
        );
        break;
      } catch (error) {
        // A number this app generated can only clash when the counter is behind
        // the records, which a backfill leaves behind it. Take the next one.
        if (!typedNumber && duplicateOn(error, 'staffNumber') && attempts++ < 1) {
          continue;
        }
        throw this.mapError(error);
      }
    }

    const invite: InviteStatus = invited
      ? await this.queueInvite(String(employee.userId))
      : 'NOT_REQUIRED';

    return { employee, invite };
  }

  /**
   * Writes a whole sheet of employees: one transaction, so the import lands all
   * of its rows or none of them.
   */
  async createImported(
    rows: ImportedEmployee[],
    actor: JwtPayload,
  ): Promise<ImportedEmployeeResult[]> {
    if (rows.length === 0) return [];
    if (rows.some((row) => row.basicSalary !== 0)) {
      this.assertCanEditSalaries(actor);
    }

    const { departments } = await this.settings.get();
    const defaultDepartment = departments[0] ?? 'General';
    const hashes = await Promise.all(
      rows.map(() => bcrypt.hash(randomBytes(32).toString('hex'), 10)),
    );

    const created: EmployeeDocument[] = [];
    await withTransaction(this.connection, async (session) => {
      for (const [index, row] of rows.entries()) {
        const department =
          findDepartment(departments, row.department) ?? defaultDepartment;
        const employee = await this.insertEmployee({
          session,
          actor,
          fields: row,
          role: Role.EMPLOYEE,
          passwordHash: hashes[index],
          invited: true,
          managerId: row.managerId,
          managerName: row.managerName ?? undefined,
          department,
          salary: { basicSalary: row.basicSalary },
          staffNumber: row.staffNumber,
        });
        created.push(employee);
      }

      // A manager who is another row of the same sheet only exists now, so the
      // reporting line is set in a second pass, still inside the transaction.
      const byEmail = new Map(
        created.map((employee) => [employee.email.toLowerCase(), employee]),
      );
      for (const [index, row] of rows.entries()) {
        if (row.managerId || !row.managerEmail) continue;
        const manager = byEmail.get(row.managerEmail.toLowerCase());
        if (!manager) continue;
        await this.employeeModel
          .updateOne(
            { _id: created[index]._id },
            { managerId: manager._id },
            { session },
          )
          .exec();
      }
    });

    return created.map((employee) => ({
      employeeId: String(employee._id),
      userId: String(employee.userId),
      email: employee.email,
    }));
  }

  /** Queues the invitation email of each account, and says how each one went. */
  async sendInvites(userIds: string[]): Promise<InviteStatus[]> {
    return Promise.all(userIds.map((userId) => this.queueInvite(userId)));
  }

  /**
   * The account, the record, the salary and the audit entry of one employee,
   * written in the caller's transaction.
   */
  private async insertEmployee(
    input: InsertEmployeeInput,
  ): Promise<EmployeeDocument> {
    const { session, fields } = input;
    const user = await this.users.create(
      {
        email: fields.email,
        password: input.passwordHash,
        role: input.role,
        invitedAt: input.invited ? new Date() : null,
      },
      session,
    );
    const [created] = await this.employeeModel.create(
      [
        {
          userId: user._id,
          firstName: fields.firstName,
          lastName: fields.lastName,
          email: fields.email,
          phone: fields.phone,
          position: fields.position,
          department: input.department,
          staffNumber:
            input.staffNumber ?? (await nextStaffNumber(this.connection, session)),
          joinDate: new Date(fields.joinDate),
          bio: fields.bio ?? '',
          canCheckInAnywhere: fields.canCheckInAnywhere ?? false,
          managerId: input.managerId,
        },
      ],
      { session },
    );
    await this.salaries.upsert(created._id, input.salary, session);
    // The account carries the deactivation flag, derived from the record that
    // was just written instead of assumed.
    await this.users.setAccessRevoked(
      created.userId,
      created._id,
      isDeactivated(created),
      session,
    );
    await this.audit.record(
      {
        action: AuditAction.EMPLOYEE_CREATED,
        actor: input.actor,
        targetId: created._id,
        targetLabel: fullName(created),
        changes: describeValues({
          email: created.email,
          role: input.role,
          position: created.position,
          department: created.department,
          joinDate: created.joinDate,
          ...(input.managerName ? { manager: input.managerName } : {}),
          ...salaryAuditValues(input.salary),
        }),
      },
      session,
    );
    return created;
  }

  async resendInvite(id: string, actor: JwtPayload) {
    const employee = await this.findById(id);
    if (!employee) throw new NotFoundException('Employee not found');
    if (employee.isDeleted) {
      throw new BadRequestException('This employee is deactivated');
    }

    const user = await this.users.findById(employee.userId.toString());
    if (!user?.invitedAt) {
      throw new BadRequestException('This employee has already set a password');
    }

    const invite = await this.queueInvite(user.id);
    if (invite === 'QUEUED') {
      await this.audit.recordBestEffort({
        action: AuditAction.EMPLOYEE_INVITED,
        actor,
        targetId: employee._id,
        targetLabel: fullName(employee),
        changes: [],
      });
    }

    return { success: true, invite };
  }

  async update(id: string, dto: UpdateEmployeeDto, actor: JwtPayload) {
    const employee = await this.findById(id);
    if (!employee) throw new NotFoundException('Employee not found');

    const {
      password,
      role,
      joinDate,
      basicSalary,
      components,
      allowances,
      deductions,
      managerId,
      staffNumber,
      ...fields
    } = dto;
    const typedNumber = await this.typedStaffNumber(
      staffNumber,
      employee.staffNumber,
      id,
    );
    if (fields.department !== undefined) {
      fields.department = await this.departmentFor(fields.department);
    }
    const employeeChanges = {
      ...fields,
      ...(joinDate ? { joinDate: new Date(joinDate) } : {}),
      ...(managerId !== undefined ? { managerId } : {}),
      ...(typedNumber ? { staffNumber: typedNumber } : {}),
    };
    const salaryChanges = this.salaryFrom({
      basicSalary,
      components,
      allowances,
      deductions,
    });
    if (Object.keys(salaryChanges).length > 0) {
      if (hasSalaryFigures(salaryChanges)) {
        this.assertCanEditSalaries(actor);
      } else {
        // Sending zeros is how a form that may not show salaries saves the
        // rest of a record. It may only do that to a salary with nothing in
        // it, so it can never empty one it was not allowed to see.
        await this.assertSalaryIsEmpty(employee._id, actor);
      }
    }

    const currentManagerId = employee.managerId
      ? String(employee.managerId)
      : null;
    if (managerId && managerId !== currentManagerId) {
      await this.assertValidManager(id, managerId);
    }
    if (role) this.assertCanManageAdminAccess(actor);
    if (role === Role.ADMIN) {
      await this.assertHasNoActiveReports(
        employee._id,
        'changing this employee to Admin',
      );
    }
    if (dto.employmentStatus === EmploymentStatus.INACTIVE) {
      await this.assertHasNoActiveReports(
        employee._id,
        'deactivating this employee',
      );
    }

    const userChanges: Parameters<UsersService['updateById']>[1] = {};
    if (dto.email) userChanges.email = dto.email;
    if (role) userChanges.role = role;
    if (password) {
      userChanges.password = await bcrypt.hash(password, 10);
      userChanges.invitedAt = null;
    }

    const events = await this.collectAuditEvents(employee, actor, {
      employeeChanges,
      salaryChanges,
      role,
      passwordChanged: Boolean(password),
      managerId,
    });

    try {
      await withTransaction(this.connection, async (session) => {
        await this.employeeModel
          .updateOne({ _id: id }, employeeChanges, { session })
          .exec();
        if (Object.keys(salaryChanges).length > 0) {
          await this.salaries.upsert(employee._id, salaryChanges, session);
        }
        if (Object.keys(userChanges).length > 0) {
          await this.users.updateById(
            employee.userId.toString(),
            userChanges,
            session,
          );
        }
        if (dto.employmentStatus !== undefined) {
          // Derived from the state this update writes, so the account flag and
          // the record cannot disagree.
          await this.users.setAccessRevoked(
            employee.userId,
            employee._id,
            isDeactivated({
              isDeleted: employee.isDeleted,
              employmentStatus: dto.employmentStatus,
            }),
            session,
          );
        }
        await this.audit.record(events, session);
      });
    } catch (error) {
      throw this.mapError(error);
    }

    if (
      role ||
      password ||
      dto.employmentStatus === EmploymentStatus.INACTIVE
    ) {
      await this.sessions.revokeAllForUser(employee.userId.toString());
    }

    return { success: true };
  }

  async remove(id: string, actor: JwtPayload) {
    const employee = await this.findById(id);
    if (!employee) throw new NotFoundException('Employee not found');
    if (employee.isDeleted) return { success: true };
    await this.assertHasNoActiveReports(
      employee._id,
      'deactivating this employee',
    );

    const deactivation = {
      isDeleted: true,
      employmentStatus: EmploymentStatus.INACTIVE,
    };

    await withTransaction(this.connection, async (session) => {
      await this.employeeModel
        .updateOne({ _id: id }, deactivation, { session })
        .exec();
      await this.users.setAccessRevoked(
        employee.userId,
        employee._id,
        isDeactivated(deactivation),
        session,
      );
      await this.audit.record(
        {
          action: AuditAction.EMPLOYEE_DEACTIVATED,
          actor,
          targetId: employee._id,
          targetLabel: fullName(employee),
          changes: [
            {
              field: 'employmentStatus',
              from: employee.employmentStatus,
              to: EmploymentStatus.INACTIVE,
            },
          ],
        },
        session,
      );
    });

    await this.sessions.revokeAllForUser(employee.userId.toString());

    return { success: true };
  }

  async updateBio(userId: string, bio: string) {
    const employee = await this.findByUserId(userId);
    if (!employee) throw new NotFoundException('Employee not found');
    if (employee.isDeleted) {
      throw new ForbiddenException(
        'Your account is deactivated. You cannot update your profile.',
      );
    }
    await this.employeeModel.updateOne({ _id: employee._id }, { bio }).exec();
    return { success: true };
  }

  /**
   * The salary a request asks to write. Named components are the shape the
   * screens send; the two figures older clients still send are read as the
   * lines they stood for, and the two shapes are never mixed in one request.
   */
  private salaryFrom(dto: {
    basicSalary?: number;
    components?: SalaryComponent[];
    allowances?: number;
    deductions?: number;
  }): SalaryAmounts {
    const changes: SalaryAmounts = {};
    if (dto.basicSalary !== undefined) changes.basicSalary = dto.basicSalary;

    if (dto.components !== undefined) {
      if (dto.allowances !== undefined || dto.deductions !== undefined) {
        throw new BadRequestException(
          'Send either the salary components or the allowances and deductions, not both',
        );
      }

      const components = normalizeComponents(dto.components);
      const problem = componentProblem(components);
      if (problem) throw new BadRequestException(problem);
      changes.components = components;
    } else if (dto.allowances !== undefined || dto.deductions !== undefined) {
      changes.components = componentsFromTotals(
        dto.allowances ?? 0,
        dto.deductions ?? 0,
      );
    }

    return changes;
  }

  /**
   * Departments live in the company settings: a new employee gets the first
   * one unless the admin picked another, and an unknown name is refused.
   */
  private async assertKnownDepartment(name: string) {
    const { departments } = await this.settings.get();
    if (!findDepartment(departments, name)) {
      throw new BadRequestException('Unknown department');
    }
  }

  private async departmentFor(requested: string | undefined) {
    const { departments } = await this.settings.get();
    if (!requested?.trim()) return departments[0];

    const match = findDepartment(departments, requested);
    if (!match) {
      throw new BadRequestException(
        'Choose a department from the company settings',
      );
    }
    return match;
  }

  private assertCanManageAdminAccess(actor: JwtPayload) {
    if (!actor.isOwnerAdmin) {
      throw new ForbiddenException(
        'Only the owner admin can change who has admin access.',
      );
    }
  }

  private async assertSalaryIsEmpty(
    employeeId: Types.ObjectId,
    actor: JwtPayload,
  ) {
    const current = await this.salaries.getForEmployee(employeeId);
    if (current.basicSalary !== 0 || current.components.length > 0) {
      this.assertCanEditSalaries(actor);
    }
  }

  private assertCanEditSalaries(actor: JwtPayload) {
    if (!hasPermission(actor, AdminPermission.VIEW_SALARIES)) {
      throw new ForbiddenException(
        'Your admin account does not have permission to change salaries.',
      );
    }
  }

  private async queueInvite(userId: string): Promise<InviteStatus> {
    try {
      await this.inngest.send('auth/invite.requested', { userId });
      return 'QUEUED';
    } catch (error) {
      this.logger.warn(`Failed to queue the invitation: ${String(error)}`);
      return 'FAILED';
    }
  }

  private async collectAuditEvents(
    employee: EmployeeDocument,
    actor: JwtPayload,
    input: UpdateAuditInput,
  ) {
    const target = {
      actor,
      targetId: employee._id,
      targetLabel: fullName(employee),
    };
    const events: AuditEvent[] = [];

    const profileChanges = diffFields(
      employee.toObject(),
      input.employeeChanges,
      EMPLOYEE_AUDIT_FIELDS,
    );
    if (input.role) {
      const user = await this.users.findById(employee.userId.toString());
      if (user && user.role !== input.role) {
        profileChanges.push({ field: 'role', from: user.role, to: input.role });
      }
    }
    profileChanges.push(
      ...(await this.describeManagerChange(employee, input.managerId)),
    );
    if (profileChanges.length > 0) {
      events.push({
        action: AuditAction.EMPLOYEE_UPDATED,
        ...target,
        changes: profileChanges,
      });
    }

    if (Object.keys(input.salaryChanges).length > 0) {
      const current = await this.salaries.getForEmployee(employee._id);
      const salaryDiff = describeSalaryChange(current, input.salaryChanges);
      if (salaryDiff.length > 0) {
        events.push({
          action: AuditAction.SALARY_UPDATED,
          ...target,
          changes: salaryDiff,
        });
      }
    }

    if (input.passwordChanged) {
      events.push({
        action: AuditAction.EMPLOYEE_PASSWORD_RESET,
        ...target,
        changes: [],
      });
    }

    return events;
  }

  async findApprovers(employee: {
    managerId?: Types.ObjectId | null;
  }): Promise<ManagerRef[]> {
    const approvers: ManagerRef[] = [];
    const seen = new Set<string>();
    let nextId = employee.managerId ? String(employee.managerId) : null;

    while (nextId && !seen.has(nextId) && seen.size < MAX_MANAGER_LEVELS) {
      seen.add(nextId);
      const manager = await this.employeeModel
        .findById(nextId)
        .select(
          'userId firstName lastName position managerId isDeleted employmentStatus',
        )
        .lean()
        .exec();
      if (!manager) break;

      if (
        !manager.isDeleted &&
        manager.employmentStatus === EmploymentStatus.ACTIVE
      ) {
        approvers.push({
          employeeId: String(manager._id),
          userId: String(manager.userId),
          name: fullName(manager),
          position: manager.position,
        });
      }
      nextId = manager.managerId ? String(manager.managerId) : null;
    }

    return approvers;
  }

  private async managerNames(
    ids: ReadonlyArray<Types.ObjectId | string | null | undefined>,
  ) {
    const unique = [...new Set(ids.flatMap((id) => (id ? [String(id)] : [])))];
    if (unique.length === 0) return new Map<string, string>();

    const managers = await this.employeeModel
      .find({ _id: { $in: unique } })
      .select('firstName lastName')
      .lean()
      .exec();

    return new Map(
      managers.map(
        (manager) => [String(manager._id), fullName(manager)] as const,
      ),
    );
  }

  private async describeManagerChange(
    employee: EmployeeDocument,
    managerId: string | null | undefined,
  ): Promise<AuditChange[]> {
    if (managerId === undefined) return [];

    const before = employee.managerId ? String(employee.managerId) : null;
    if (before === managerId) return [];

    const names = await this.managerNames([before, managerId]);
    return [
      {
        field: 'manager',
        from: before ? (names.get(before) ?? null) : null,
        to: managerId ? (names.get(managerId) ?? null) : null,
      },
    ];
  }

  private async assertValidManager(
    employeeId: string | null,
    managerId: string,
  ) {
    const manager = await this.employeeModel
      .findById(managerId)
      .select('userId isDeleted employmentStatus')
      .lean()
      .exec();
    if (!manager) throw new BadRequestException('Manager not found');
    if (
      manager.isDeleted ||
      manager.employmentStatus !== EmploymentStatus.ACTIVE
    ) {
      throw new BadRequestException('The manager must be an active employee');
    }

    const account = await this.users.findById(manager.userId.toString());
    if (account?.role !== Role.EMPLOYEE) {
      throw new BadRequestException(
        'Only accounts with the Employee role can be managers',
      );
    }

    const problem = findHierarchyProblem(
      await this.loadManagerLinks(),
      employeeId,
      managerId,
    );
    if (problem) throw new BadRequestException(problem);
  }

  private async assertHasNoActiveReports(
    employeeId: Types.ObjectId | string,
    action: string,
  ) {
    const reports = await this.employeeModel
      .countDocuments({
        managerId: employeeId,
        isDeleted: { $ne: true },
        employmentStatus: EmploymentStatus.ACTIVE,
      })
      .exec();
    if (reports === 0) return;

    throw new BadRequestException(
      `Move ${reports} direct report${reports === 1 ? '' : 's'} to another manager before ${action}`,
    );
  }

  private async loadManagerLinks(): Promise<ManagerLinks> {
    const employees = await this.employeeModel
      .find({
        isDeleted: { $ne: true },
        employmentStatus: EmploymentStatus.ACTIVE,
      })
      .select('managerId')
      .lean()
      .exec();

    return new Map(
      employees.map(
        (employee) =>
          [
            String(employee._id),
            employee.managerId ? String(employee.managerId) : null,
          ] as const,
      ),
    );
  }

  private mapError(error: unknown) {
    if (duplicateOn(error, 'staffNumber')) {
      return new ConflictException('That staff number is already taken');
    }
    if (duplicateOn(error, 'email')) {
      return new BadRequestException('Email already exists');
    }
    return error;
  }

  /**
   * The number the admin typed, once it is a number and nobody else has it. A
   * blank one means "give the next", so it is not a change.
   */
  private async typedStaffNumber(
    value: string | undefined,
    current?: string,
    exceptId?: string,
  ) {
    const typed = value?.trim();
    if (!typed) return undefined;

    const problem = staffNumberProblem(typed);
    if (problem) throw new BadRequestException(problem);
    // Typing the number it already has is not a change, and not a clash.
    if (current && sameStaffNumber(typed, current)) return undefined;
    await this.assertStaffNumberFree(typed, exceptId);
    return typed;
  }

  private async assertStaffNumberFree(staffNumber: string, exceptId?: string) {
    const holder = await this.employeeModel
      .findOne({
        staffNumber,
        ...(exceptId ? { _id: { $ne: exceptId } } : {}),
      })
      .collation({ locale: 'en', strength: 2 })
      .select('firstName lastName staffNumber')
      .lean()
      .exec();

    if (holder) {
      throw new ConflictException(
        `${holder.staffNumber} already belongs to ${fullName(holder)}`,
      );
    }
  }
}

/** Whether Mongo refused the write because of one field's unique index. */
function duplicateOn(error: unknown, field: string) {
  if (typeof error !== 'object' || error === null) return false;
  const write = error as { code?: number; keyPattern?: Record<string, unknown> };
  return write.code === 11000 && Boolean(write.keyPattern?.[field]);
}

/** The salary figures a create writes into its audit entry. */
function salaryAuditValues(salary: SalaryAmounts): Record<string, unknown> {
  return {
    ...(salary.basicSalary !== undefined
      ? { basicSalary: salary.basicSalary }
      : {}),
    ...(salary.components ? { components: componentsText(salary.components) } : {}),
  };
}

/** `Social insurance -11%, Housing allowance +800`, in the order stored. */
function componentsText(components: readonly SalaryComponent[]) {
  return components.map(describeComponent).join(', ');
}

/**
 * What changed between the stored salary and the figures a request writes. The
 * components are compared as the lines they read as, so the audit log says
 * "Social insurance -11%" instead of dumping a list of objects.
 */
function describeSalaryChange(
  current: SalaryView,
  changes: SalaryAmounts,
): AuditChange[] {
  const diff: AuditChange[] = [];

  if (
    changes.basicSalary !== undefined &&
    changes.basicSalary !== current.basicSalary
  ) {
    diff.push({
      field: 'basicSalary',
      from: current.basicSalary,
      to: changes.basicSalary,
    });
  }

  if (changes.components !== undefined) {
    const before = componentsText(current.components);
    const after = componentsText(changes.components);
    if (before !== after) {
      diff.push({ field: 'components', from: before, to: after });
    }
  }

  return diff;
}

/** Whether a salary write carries a figure, rather than clearing the record. */
function hasSalaryFigures(changes: SalaryAmounts) {
  if (changes.basicSalary !== undefined && changes.basicSalary !== 0) {
    return true;
  }

  return (changes.components ?? []).some((component) => component.value !== 0);
}
