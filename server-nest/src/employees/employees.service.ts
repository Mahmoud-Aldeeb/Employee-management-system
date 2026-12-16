import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import bcrypt from 'bcrypt';
import { randomBytes } from 'crypto';
import type { Connection, Model, Types } from 'mongoose';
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
import { demoScope } from '../demo/demo.constants.js';
import { InngestService } from '../inngest/inngest.service.js';
import {
  SalariesService,
  toSalaryView,
  type SalaryAmounts,
} from '../salaries/salaries.service.js';
import { SessionsService } from '../sessions/sessions.service.js';
import { UsersService } from '../users/users.service.js';
import { CreateEmployeeDto } from './dto/create-employee.dto.js';
import { ListEmployeesQueryDto } from './dto/list-employees-query.dto.js';
import { UpdateEmployeeDto } from './dto/update-employee.dto.js';
import { isDeactivated } from './deactivation-rules.js';
import { fullName } from './employee-name.js';
import {
  findHierarchyProblem,
  MAX_MANAGER_LEVELS,
  type ManagerLinks,
  type ManagerRef,
} from './manager-hierarchy.js';
import { Employee, type EmployeeDocument } from './schemas/employee.schema.js';

const EMPLOYEE_AUDIT_FIELDS = [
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
] as const;

const NAME_SEARCH_FIELDS = ['firstName', 'lastName'] as const;
const NAME_MATCH_LIMIT = 1000;
const DIRECTORY_LIMIT = 5000;

const SALARY_AUDIT_FIELDS = [
  'basicSalary',
  'allowances',
  'deductions',
] as const;

export type InviteStatus = 'NOT_REQUIRED' | 'QUEUED' | 'FAILED';

interface PopulatedUser {
  email: string;
  role: Role;
  invitedAt: Date | null;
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
    if (query.department)
      await this.assertKnownDepartment(query.department, actor);
    const scope = allOf(
      { email: demoScope(actor.email).email },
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
        id: String(employee._id),
        managerId,
        managerName: managerId ? (managerNames.get(managerId) ?? null) : null,
        ...(canViewSalaries
          ? {
              basicSalary: salary.basicSalary,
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

  async directory(actor: JwtPayload) {
    const employees = await this.employeeModel
      .find({ email: demoScope(actor.email).email })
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

  async salaryOf(id: string, actor: JwtPayload) {
    const employee = await this.employeeModel
      .findOne({ _id: id, email: demoScope(actor.email).email })
      .select('_id')
      .lean()
      .exec();
    if (!employee) throw new NotFoundException('Employee not found');

    return this.salaries.getForEmployee(employee._id);
  }

  /** Ids of every employee record of the viewer's own company. */
  async idsInScope(viewerEmail: string) {
    const employees = await this.employeeModel
      .find({ email: demoScope(viewerEmail).email })
      .select('_id')
      .lean()
      .exec();

    return employees.map((employee) => employee._id);
  }

  async findIdsByName(
    term: string,
    viewerEmail: string,
  ): Promise<Types.ObjectId[]> {
    const clause: MongoFilter | null = searchClause(term, NAME_SEARCH_FIELDS);
    if (!clause) return [];

    const matches = await this.employeeModel
      .find(allOf(clause, { email: demoScope(viewerEmail).email }))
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

  accessSummaries(userIds: string[], employeeIds: string[], actor: JwtPayload) {
    const clauses = [];
    if (userIds.length > 0) clauses.push({ userId: { $in: userIds } });
    if (employeeIds.length > 0) clauses.push({ _id: { $in: employeeIds } });
    if (clauses.length === 0) return Promise.resolve([]);

    return this.employeeModel
      .find(allOf({ email: demoScope(actor.email).email }, { $or: clauses }))
      .select('userId firstName lastName position department isDeleted')
      .lean()
      .exec();
  }

  /**
   * A record by id, without a company check: for ids that came out of data the
   * viewer already sees, such as a leave or a payslip. An id that arrives from
   * the caller goes through findInScope instead.
   */
  findById(id: string) {
    return this.employeeModel.findById(id).exec();
  }

  /**
   * One employee record, only when it belongs to the viewer's company: an id
   * from the other company is not found.
   */
  findInScope(id: string, viewerEmail: string) {
    return this.employeeModel
      .findOne({ _id: id, email: demoScope(viewerEmail).email })
      .exec();
  }

  async findActiveIdsByDepartment(department: string, viewerEmail: string) {
    const employees = await this.employeeModel
      .find({
        department,
        isDeleted: { $ne: true },
        email: demoScope(viewerEmail).email,
      })
      .select('_id')
      .lean()
      .exec();

    return employees.map((employee) => employee._id);
  }

  async create(dto: CreateEmployeeDto, actor: JwtPayload) {
    const invited = dto.password === undefined;
    if (invited && this.config.get<boolean>('DEMO_MODE') === true) {
      throw new BadRequestException(
        'Invitations are disabled in demo mode. Set a password instead.',
      );
    }

    const hashed = await bcrypt.hash(
      dto.password ?? randomBytes(32).toString('hex'),
      10,
    );
    const role = dto.role ?? Role.EMPLOYEE;
    if (role === Role.ADMIN) this.assertCanManageAdminAccess(actor);
    const salary = {
      basicSalary: dto.basicSalary ?? 0,
      allowances: dto.allowances ?? 0,
      deductions: dto.deductions ?? 0,
    };
    if (Object.values(salary).some((amount) => amount !== 0)) {
      this.assertCanEditSalaries(actor);
    }

    const managerId = dto.managerId ?? null;
    if (managerId) await this.assertValidManager(null, managerId, actor.email);
    const managerName = managerId
      ? (await this.managerNames([managerId])).get(managerId)
      : undefined;
    const department = await this.departmentFor(dto.department, actor);

    let employee: EmployeeDocument;
    try {
      employee = await withTransaction(this.connection, async (session) => {
        const user = await this.users.create(
          {
            email: dto.email,
            password: hashed,
            role,
            invitedAt: invited ? new Date() : null,
          },
          session,
        );
        const [created] = await this.employeeModel.create(
          [
            {
              userId: user._id,
              firstName: dto.firstName,
              lastName: dto.lastName,
              email: dto.email,
              phone: dto.phone,
              position: dto.position,
              department,
              joinDate: new Date(dto.joinDate),
              bio: dto.bio ?? '',
              canCheckInAnywhere: dto.canCheckInAnywhere ?? false,
              managerId,
            },
          ],
          { session },
        );
        await this.salaries.upsert(created._id, salary, session);
        // The account carries the deactivation flag, derived from the record
        // that was just written instead of assumed.
        await this.users.setAccessRevoked(
          created.userId,
          created._id,
          isDeactivated(created),
          session,
        );
        await this.audit.record(
          {
            action: AuditAction.EMPLOYEE_CREATED,
            actor,
            targetId: created._id,
            targetLabel: fullName(created),
            changes: describeValues({
              email: created.email,
              role,
              position: created.position,
              department: created.department,
              joinDate: created.joinDate,
              ...(managerName ? { manager: managerName } : {}),
              ...salary,
            }),
          },
          session,
        );
        return created;
      });
    } catch (error) {
      throw this.mapError(error);
    }

    const invite: InviteStatus = invited
      ? await this.queueInvite(String(employee.userId))
      : 'NOT_REQUIRED';

    return { employee, invite };
  }

  async resendInvite(id: string, actor: JwtPayload) {
    const employee = await this.findInScope(id, actor.email);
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
    const employee = await this.findInScope(id, actor.email);
    if (!employee) throw new NotFoundException('Employee not found');

    const {
      password,
      role,
      joinDate,
      basicSalary,
      allowances,
      deductions,
      managerId,
      ...fields
    } = dto;
    if (fields.department !== undefined) {
      fields.department = await this.departmentFor(fields.department, actor);
    }
    const employeeChanges = {
      ...fields,
      ...(joinDate ? { joinDate: new Date(joinDate) } : {}),
      ...(managerId !== undefined ? { managerId } : {}),
    };
    const salaryChanges: Partial<SalaryAmounts> = {
      ...(basicSalary !== undefined ? { basicSalary } : {}),
      ...(allowances !== undefined ? { allowances } : {}),
      ...(deductions !== undefined ? { deductions } : {}),
    };
    if (Object.keys(salaryChanges).length > 0) {
      this.assertCanEditSalaries(actor);
    }

    const currentManagerId = employee.managerId
      ? String(employee.managerId)
      : null;
    if (managerId && managerId !== currentManagerId) {
      await this.assertValidManager(id, managerId, actor.email);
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
    const employee = await this.findInScope(id, actor.email);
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
   * Departments live in the company settings: a new employee gets the first
   * one unless the admin picked another, and an unknown name is refused.
   */
  private async assertKnownDepartment(name: string, actor: JwtPayload) {
    const { departments } = await this.settings.forEmail(actor.email);
    if (!findDepartment(departments, name)) {
      throw new BadRequestException('Unknown department');
    }
  }

  private async departmentFor(
    requested: string | undefined,
    actor: JwtPayload,
  ) {
    const { departments } = await this.settings.forEmail(actor.email);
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
      const salaryDiff = diffFields(
        { ...current },
        input.salaryChanges,
        SALARY_AUDIT_FIELDS,
      );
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
    viewerEmail: string,
  ) {
    const manager = await this.employeeModel
      .findOne({ _id: managerId, email: demoScope(viewerEmail).email })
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
    if (
      typeof error === 'object' &&
      error !== null &&
      (error as { code?: number }).code === 11000
    ) {
      return new BadRequestException('Email already exists');
    }
    return error;
  }
}
