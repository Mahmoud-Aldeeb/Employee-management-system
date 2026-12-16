import { getModelToken } from '@nestjs/mongoose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Model } from 'mongoose';
import { backfillRevokedAccess } from '../src/backfill-revoked-access.js';
import { EmploymentStatus } from '../src/common/enums/employment-status.enum.js';
import { Role } from '../src/common/enums/role.enum.js';
import { Employee } from '../src/employees/schemas/employee.schema.js';
import { User } from '../src/users/schemas/user.schema.js';
import { UsersService } from '../src/users/users.service.js';
import { createTestContext } from './utils/test-app.js';

describe('Backfilling revoked access', () => {
  let ctx: Awaited<ReturnType<typeof createTestContext>>;
  let employeeModel: Model<Employee>;
  let userModel: Model<User>;
  let accountIds: string[];

  beforeAll(async () => {
    ctx = await createTestContext();
    employeeModel = ctx.app.get<Model<Employee>>(getModelToken(Employee.name));
    userModel = ctx.app.get<Model<User>>(getModelToken(User.name));

    const users = ctx.app.get(UsersService);
    const employeeAccount = await users.create({
      email: 'legacy-employee@test.local',
      password: 'test-hash',
      role: Role.EMPLOYEE,
    });
    const employee = await employeeModel.create({
      userId: employeeAccount._id,
      firstName: 'Legacy',
      lastName: 'Employee',
      email: 'legacy-employee@test.local',
      phone: '+201000000001',
      position: 'Developer',
      employmentStatus: EmploymentStatus.INACTIVE,
      joinDate: new Date('2024-01-01T00:00:00.000Z'),
    });
    const linkedAdmin = await users.create({
      email: 'legacy-admin@test.local',
      password: 'test-hash',
      role: Role.ADMIN,
      employeeId: employee._id,
    });

    accountIds = [String(employeeAccount._id), String(linkedAdmin._id)];
    await userModel
      .updateMany(
        { _id: { $in: accountIds } },
        { $unset: { accessRevoked: 1 } },
      )
      .exec();
  });

  afterAll(async () => {
    if (ctx) await ctx.close();
  });

  it('flags a legacy deactivated employee and changes nothing on a second run', async () => {
    const dryRunChanges = await backfillRevokedAccess(
      employeeModel,
      userModel,
      true,
    );
    expect(dryRunChanges).toBe(2);

    const dryRunAccounts = await userModel
      .find({ _id: { $in: accountIds } })
      .select('accessRevoked')
      .lean()
      .exec();
    expect(dryRunAccounts.every((account) => account.accessRevoked)).toBe(
      false,
    );

    const firstRunChanges = await backfillRevokedAccess(
      employeeModel,
      userModel,
    );
    expect(firstRunChanges).toBe(2);

    const firstRunAccounts = await userModel
      .find({ _id: { $in: accountIds } })
      .select('accessRevoked')
      .lean()
      .exec();
    expect(firstRunAccounts).toHaveLength(2);
    expect(firstRunAccounts.every((account) => account.accessRevoked)).toBe(
      true,
    );

    const secondRunChanges = await backfillRevokedAccess(
      employeeModel,
      userModel,
    );
    expect(secondRunChanges).toBe(0);

    const secondRunAccounts = await userModel
      .find({ _id: { $in: accountIds } })
      .select('accessRevoked')
      .lean()
      .exec();
    expect(secondRunAccounts).toEqual(firstRunAccounts);
  });
});
