import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { describeValues } from '../audit/audit-diff.js';
import { AuditService } from '../audit/audit.service.js';
import { AuditAction } from '../audit/audit.types.js';
import { effectivePermissions } from '../auth/admin-access.js';
import type { JwtPayload } from '../auth/strategies/jwt.strategy.js';
import { Role } from '../common/enums/role.enum.js';
import { fullName } from '../employees/employee-name.js';
import { EmployeesService } from '../employees/employees.service.js';
import { UsersService } from '../users/users.service.js';
import { GrantAdminAccessDto } from './dto/grant-admin-access.dto.js';
import { LinkAdminEmployeeDto } from './dto/link-admin-employee.dto.js';
import { UpdateAdminPermissionsDto } from './dto/update-admin-permissions.dto.js';

interface EmployeeSummary {
  _id: unknown;
  userId: unknown;
  firstName: string;
  lastName: string;
  position: string;
  isDeleted?: boolean;
}

@Injectable()
export class AdminAccessService {
  constructor(
    private readonly users: UsersService,
    private readonly employees: EmployeesService,
    private readonly audit: AuditService,
  ) {}

  async list(actor: JwtPayload) {
    this.assertOwner(actor);

    const admins = await this.users.listAdmins(actor.email);
    const linkedIds = admins
      .map((admin) => admin.employeeId)
      .filter((id): id is NonNullable<typeof id> => Boolean(id))
      .map(String);
    const records = (await this.employees.accessSummaries(
      admins.map((admin) => String(admin._id)),
      linkedIds,
      actor,
    )) as unknown as EmployeeSummary[];

    const byUserId = new Map(
      records.map((record) => [String(record.userId), record] as const),
    );
    const byId = new Map(
      records.map((record) => [String(record._id), record] as const),
    );

    return {
      data: admins.map((admin) => {
        const record =
          (admin.employeeId ? byId.get(String(admin.employeeId)) : undefined) ??
          byUserId.get(String(admin._id)) ??
          null;

        return {
          id: String(admin._id),
          email: admin.email,
          isOwnerAdmin: admin.isOwnerAdmin === true,
          permissions: effectivePermissions(admin),
          employee: record
            ? {
                id: String(record._id),
                name: `${record.firstName} ${record.lastName}`.trim(),
                position: record.position,
              }
            : null,
        };
      }),
    };
  }

  async grant(dto: GrantAdminAccessDto, actor: JwtPayload) {
    this.assertOwner(actor);

    const employee = await this.employees.findInScope(
      dto.employeeId,
      actor.email,
    );
    if (!employee || employee.isDeleted) {
      throw new NotFoundException('Employee not found');
    }

    const user = await this.users.findById(String(employee.userId));
    if (!user) throw new NotFoundException('Account not found');
    if (user.role === Role.ADMIN) {
      throw new BadRequestException('This employee already has admin access');
    }

    const permissions = dto.permissions ?? [];
    await this.users.updateById(user.id, { role: Role.ADMIN, permissions });

    await this.audit.recordBestEffort({
      action: AuditAction.ADMIN_ACCESS_GRANTED,
      actor,
      targetId: employee._id,
      targetLabel: fullName(employee),
      changes: describeValues({ role: Role.ADMIN, permissions }),
    });

    return { success: true };
  }

  /**
   * Takes admin access away without touching the account itself: the user
   * stays, with the same password, the same employee record and the same
   * history, and signs in as a normal employee from now on.
   */
  async revoke(id: string, actor: JwtPayload) {
    this.assertOwner(actor);

    const admin = await this.requireAdmin(id, actor);

    if (admin.isOwnerAdmin || String(admin._id) === String(actor.id)) {
      throw new BadRequestException(
        'The owner admin cannot lose admin access.',
      );
    }

    // The owner can never be the account this removes, so this only guards a
    // company whose data has no owner flag left: removing its last admin would
    // lock everyone out of the admin area.
    if ((await this.users.countAdmins()) <= 1) {
      throw new BadRequestException(
        'This is the last admin account, so its admin access cannot be removed.',
      );
    }

    const before = effectivePermissions(admin);
    await this.users.updateById(admin.id, {
      role: Role.EMPLOYEE,
      permissions: [],
      isOwnerAdmin: false,
    });

    await this.audit.recordBestEffort({
      action: AuditAction.ADMIN_ACCESS_REVOKED,
      actor,
      targetId: admin._id,
      targetLabel: admin.email,
      changes: [
        { field: 'role', from: Role.ADMIN, to: Role.EMPLOYEE },
        {
          field: 'permissions',
          from: before.join(', ') || 'none',
          to: 'none',
        },
        {
          field: 'account',
          from: 'admin access',
          to: 'kept as an employee account, same password and data',
        },
      ],
    });

    return { success: true };
  }

  async updatePermissions(
    id: string,
    dto: UpdateAdminPermissionsDto,
    actor: JwtPayload,
  ) {
    this.assertOwner(actor);

    const admin = await this.requireAdmin(id, actor);
    if (admin.isOwnerAdmin) {
      throw new BadRequestException(
        'The owner admin always keeps all three permissions',
      );
    }

    const before = effectivePermissions(admin);
    await this.users.setPermissions(id, dto.permissions);

    await this.audit.recordBestEffort({
      action: AuditAction.ADMIN_PERMISSIONS_CHANGED,
      actor,
      targetId: admin._id,
      targetLabel: admin.email,
      changes: [
        {
          field: 'permissions',
          from: before.join(', ') || 'none',
          to: dto.permissions.join(', ') || 'none',
        },
      ],
    });

    return { success: true };
  }

  async linkEmployee(
    id: string,
    dto: LinkAdminEmployeeDto,
    actor: JwtPayload,
  ) {
    this.assertOwner(actor);

    const admin = await this.requireAdmin(id, actor);
    const employeeId = dto.employeeId ?? null;

    if (employeeId === null) {
      await this.users.setEmployee(id, null);
      await this.audit.recordBestEffort({
        action: AuditAction.ADMIN_EMPLOYEE_LINK_CHANGED,
        actor,
        targetId: admin._id,
        targetLabel: admin.email,
        changes: [{ field: 'employee', from: 'linked', to: 'none' }],
      });
      return { success: true };
    }

    const employee = await this.employees.findInScope(employeeId, actor.email);
    if (!employee || employee.isDeleted) {
      throw new NotFoundException('Employee not found');
    }

    const recordOwner = await this.users.findById(String(employee.userId));
    if (
      recordOwner &&
      recordOwner.role === Role.ADMIN &&
      String(recordOwner._id) !== String(admin._id)
    ) {
      throw new BadRequestException(
        'That employee record belongs to another admin account',
      );
    }

    const alreadyLinked = await this.users.findByEmployeeId(employeeId);
    if (alreadyLinked && String(alreadyLinked._id) !== String(admin._id)) {
      throw new BadRequestException(
        'That employee record is already linked to another account',
      );
    }

    await this.users.setEmployee(id, employeeId);
    await this.audit.recordBestEffort({
      action: AuditAction.ADMIN_EMPLOYEE_LINK_CHANGED,
      actor,
      targetId: admin._id,
      targetLabel: admin.email,
      changes: describeValues({ employee: fullName(employee) }),
    });

    return { success: true };
  }

  private async requireAdmin(id: string, actor: JwtPayload) {
    const admin = await this.users.findAdmin(id, actor.email);
    if (!admin) {
      throw new NotFoundException('Admin account not found');
    }
    return admin;
  }

  private assertOwner(actor: JwtPayload) {
    if (!actor.isOwnerAdmin) {
      throw new ForbiddenException(
        'Only the owner admin can manage admin access.',
      );
    }
  }
}
