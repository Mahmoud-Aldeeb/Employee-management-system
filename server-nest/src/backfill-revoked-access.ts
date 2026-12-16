import { NestFactory } from '@nestjs/core';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { getModelToken } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import { EmploymentStatus } from './common/enums/employment-status.enum.js';
import { Role } from './common/enums/role.enum.js';
import { Employee } from './employees/schemas/employee.schema.js';
import { User } from './users/schemas/user.schema.js';

export async function backfillRevokedAccess(
  employeeModel: Model<Employee>,
  userModel: Model<User>,
  dryRun = false,
) {
  const employees = await employeeModel
    .find({
      $or: [
        { isDeleted: true },
        { employmentStatus: { $ne: EmploymentStatus.ACTIVE } },
      ],
    })
    .select('_id userId')
    .lean()
    .exec();

  if (employees.length === 0) {
    console.log('No deactivated employees found.');
    return 0;
  }

  const employeeIds = employees.map((employee) => employee._id);
  const userIds = employees
    .map((employee) => employee.userId)
    .filter((id) => id !== null && id !== undefined);
  const accountClauses = [
    ...(userIds.length > 0 ? [{ _id: { $in: userIds } }] : []),
    { role: Role.ADMIN, employeeId: { $in: employeeIds } },
  ];
  const filter = {
    accessRevoked: { $ne: true },
    $or: accountClauses,
  };

  const changed = dryRun
    ? await userModel.countDocuments(filter).exec()
    : (await userModel
        .updateMany(filter, { $set: { accessRevoked: true } })
        .exec()).modifiedCount;

  console.log(
    `${changed} user account(s) ${dryRun ? 'would be updated' : 'updated'}.`,
  );
  return changed;
}

async function backfill() {
  const { AppModule } = await import('./app.module.js');
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn'],
  });

  try {
    await backfillRevokedAccess(
      app.get<Model<Employee>>(getModelToken(Employee.name)),
      app.get<Model<User>>(getModelToken(User.name)),
      process.argv.includes('--dry-run'),
    );
  } finally {
    await app.close();
  }
}

if (
  process.argv[1] &&
  pathToFileURL(resolve(process.argv[1])).href === import.meta.url
) {
  backfill().catch((error) => {
    console.error('Backfill failed:', error);
    process.exit(1);
  });
}
