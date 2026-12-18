import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import { AuditService } from '../../audit/audit.service.js';
import { AuditAction } from '../../audit/audit.types.js';
import { hasPermission } from '../../auth/admin-access.js';
import type { JwtPayload } from '../../auth/strategies/jwt.strategy.js';
import { AdminPermission } from '../../common/enums/admin-permission.enum.js';
import { EmploymentStatus } from '../../common/enums/employment-status.enum.js';
import { Role } from '../../common/enums/role.enum.js';
import { CompanySettingsService } from '../../company-settings/company-settings.service.js';
import { isDemoEmail } from '../../demo/demo.constants.js';
import { User } from '../../users/schemas/user.schema.js';
import {
  EmployeesService,
  type ImportedEmployee,
  type InviteStatus,
} from '../employees.service.js';
import { Employee } from '../schemas/employee.schema.js';
import { buildImportTemplate } from './import-columns.js';
import {
  ImportSheetError,
  parseSheet,
  validateRows,
  type ImportContext,
  type ImportRow,
} from './import-rules.js';
import {
  ImportBatch,
  ImportBatchStatus,
  type ImportBatchDocument,
} from './schemas/import-batch.schema.js';
import { readXlsxSheet, SheetFormatError } from './xlsx-reader.js';

/** A sheet can bring this many employees at a time, and no more. */
export const MAX_IMPORT_ROWS = 200;
export const MAX_IMPORT_BYTES = 5 * 1024 * 1024;

export interface UploadedSheet {
  originalname: string;
  size: number;
  buffer?: Buffer;
}

export interface ImportRowView {
  rowNumber: number;
  values: ImportRow['values'];
  errors: string[];
}

export interface ImportPreview {
  batchId: string;
  fileName: string;
  canInvite: boolean;
  rows: ImportRowView[];
  summary: { rows: number; ready: number; blocked: number };
  ignoredColumns: string[];
}

export interface ImportCommit {
  batchId: string;
  status: 'COMMITTED';
  created: number;
  invitations: { queued: number; failed: number };
  employees: {
    rowNumber: number;
    employeeId: string;
    email: string;
    invite: InviteStatus;
  }[];
  alreadyCommitted: boolean;
}

@Injectable()
export class EmployeesImportService {
  constructor(
    @InjectModel(ImportBatch.name)
    private readonly batches: Model<ImportBatch>,
    @InjectModel(Employee.name) private readonly employees: Model<Employee>,
    @InjectModel(User.name) private readonly users: Model<User>,
    private readonly staff: EmployeesService,
    private readonly settings: CompanySettingsService,
    private readonly audit: AuditService,
  ) {}

  template() {
    return buildImportTemplate();
  }

  /**
   * Reads the sheet and says what would happen, row by row. Nothing is written
   * but the preview itself, so the admin can look before anything exists.
   */
  async preview(
    file: UploadedSheet | undefined,
    actor: JwtPayload,
  ): Promise<ImportPreview> {
    const bytes = this.sheetBytes(file);
    const parsed = this.parse(bytes);

    if (parsed.missing.length > 0) {
      throw new BadRequestException(
        `The sheet is missing these columns: ${parsed.missing.join(', ')}`,
      );
    }
    if (parsed.rows.length === 0) {
      throw new BadRequestException(
        'The sheet has no employee rows below the header',
      );
    }
    if (parsed.rows.length > MAX_IMPORT_ROWS) {
      throw new BadRequestException(
        `A sheet can bring at most ${MAX_IMPORT_ROWS} employees at a time. Split it and import the rest after.`,
      );
    }

    this.assertMayWriteSalaries(parsed.rows, actor);
    const context = await this.contextFor(parsed.rows);
    const rows = validateRows(parsed.rows, context);

    const batch = await this.batches.create({
      actorId: actor.id,
      fileName: file?.originalname ?? 'employees.xlsx',
      rows,
      sendInvitations: !isDemoEmail(actor.email),
      status: ImportBatchStatus.PREVIEWED,
    });

    return {
      batchId: String(batch._id),
      fileName: batch.fileName,
      canInvite: batch.sendInvitations,
      rows: rows.map(toRowView),
      summary: summarise(rows),
      ignoredColumns: parsed.ignored,
    };
  }

  /**
   * Writes the rows the admin confirmed, all of them or none. A row that stopped
   * passing since the preview refuses the whole sheet.
   */
  async commit(
    batchId: string,
    sendInvitations: boolean | undefined,
    actor: JwtPayload,
  ): Promise<ImportCommit> {
    const batch = await this.claim(batchId, actor);
    if (batch.status === ImportBatchStatus.COMMITTED) {
      return this.previousCommit(batch);
    }

    const rows = batch.rows ?? [];
    const context = await this.contextFor(rows);
    const checked = validateRows(rows, context);
    const blocked = checked.filter((row) => row.errors.length > 0);

    if (blocked.length > 0) {
      batch.rows = checked;
      batch.status = ImportBatchStatus.REFUSED;
      await batch.save();
      throw new ConflictException(
        `Nothing was imported: ${blocked.length} row${blocked.length === 1 ? '' : 's'} stopped passing. Look at the sheet again.`,
      );
    }

    const invite =
      (sendInvitations ?? batch.sendInvitations) && !isDemoEmail(actor.email);

    try {
      const created = await this.staff.createImported(
        rows.map((row) => toImportedEmployee(row, context, namesOf(rows))),
        actor,
      );
      const invites = invite
        ? await this.staff.sendInvites(
            created.map((employee) => employee.userId),
          )
        : created.map(() => 'NOT_REQUIRED' as InviteStatus);

      batch.status = ImportBatchStatus.COMMITTED;
      batch.createdCount = created.length;
      batch.createdEmployeeIds = created.map((employee) => employee.employeeId);
      batch.sendInvitations = invite;
      await batch.save();

      await this.audit.recordBestEffort({
        action: AuditAction.EMPLOYEES_IMPORTED,
        actor,
        targetLabel: batch.fileName,
        changes: [
          { field: 'file', from: null, to: batch.fileName },
          { field: 'employees', from: null, to: created.length },
          {
            field: 'invitations',
            from: null,
            to: invites.filter((status) => status === 'QUEUED').length,
          },
        ],
      });

      return {
        batchId: String(batch._id),
        status: 'COMMITTED',
        created: created.length,
        invitations: {
          queued: invites.filter((status) => status === 'QUEUED').length,
          failed: invites.filter((status) => status === 'FAILED').length,
        },
        employees: created.map((employee, index) => ({
          rowNumber: rows[index].rowNumber,
          employeeId: employee.employeeId,
          email: employee.email,
          invite: invites[index],
        })),
        alreadyCommitted: false,
      };
    } catch (error) {
      batch.status = ImportBatchStatus.FAILED;
      await batch.save();
      throw this.explain(error);
    }
  }

  /**
   * Takes the batch for this one commit. A second click finds the first run's
   * outcome instead of writing the same people twice.
   */
  private async claim(batchId: string, actor: JwtPayload) {
    const existing = await this.batches
      .findOne({ _id: batchId, actorId: actor.id })
      .exec();
    if (!existing) throw new NotFoundException('Import not found');
    if (existing.status === ImportBatchStatus.COMMITTED) return existing;
    if (existing.status === ImportBatchStatus.REFUSED) {
      throw new ConflictException(
        'This import was refused, so nothing was written. Upload the sheet again.',
      );
    }
    if (existing.status === ImportBatchStatus.FAILED) {
      throw new ConflictException(
        'This import failed and nothing was written. Upload the sheet again.',
      );
    }

    const claimed = await this.batches
      .findOneAndUpdate(
        { _id: batchId, status: ImportBatchStatus.PREVIEWED },
        { $set: { status: ImportBatchStatus.COMMITTING } },
        { returnDocument: 'after' },
      )
      .exec();
    if (!claimed) throw new ConflictException('This import is already running');
    return claimed;
  }

  private previousCommit(batch: ImportBatchDocument): ImportCommit {
    return {
      batchId: String(batch._id),
      status: 'COMMITTED',
      created: batch.createdCount,
      invitations: { queued: 0, failed: 0 },
      employees: [],
      alreadyCommitted: true,
    };
  }

  private sheetBytes(file: UploadedSheet | undefined) {
    const bytes = file?.buffer;
    if (!bytes || bytes.length === 0) {
      throw new BadRequestException('Choose an .xlsx file to upload');
    }
    if (!/\.xlsx$/i.test(file?.originalname ?? '')) {
      throw new BadRequestException(
        'Only .xlsx files can be imported. Open the sheet in Excel and save it as .xlsx.',
      );
    }
    if (bytes.length > MAX_IMPORT_BYTES) {
      throw new BadRequestException(
        `The sheet is larger than ${MAX_IMPORT_BYTES / (1024 * 1024)} MB`,
      );
    }
    return bytes;
  }

  private parse(bytes: Buffer) {
    try {
      return parseSheet(readXlsxSheet(bytes));
    } catch (error) {
      if (error instanceof SheetFormatError) {
        throw new BadRequestException(
          'That file could not be read as an .xlsx sheet',
        );
      }
      if (error instanceof ImportSheetError) {
        throw new BadRequestException(error.message);
      }
      throw error;
    }
  }

  /**
   * Everything the rows are checked against: the departments the company has,
   * the emails that are already taken, and the managers already on the payroll
   * with the reporting chains they sit in.
   */
  private async contextFor(rows: ImportRow[]): Promise<ImportContext> {
    const { departments } = await this.settings.get();
    const emails = rows
      .map((row) => row.values.email)
      .filter((email) => email !== '');
    const insensitive = { locale: 'en', strength: 2 } as const;

    const [accounts, records, active] = await Promise.all([
      emails.length > 0
        ? this.users
            .find({ email: { $in: emails } })
            .collation(insensitive)
            .select('email')
            .lean()
            .exec()
        : Promise.resolve([]),
      emails.length > 0
        ? this.employees
            .find({ email: { $in: emails } })
            .collation(insensitive)
            .select('email')
            .lean()
            .exec()
        : Promise.resolve([]),
      this.employees
        .find({
          isDeleted: { $ne: true },
          employmentStatus: EmploymentStatus.ACTIVE,
        })
        .select('firstName lastName email managerId userId')
        .lean()
        .exec(),
    ]);

    const takenEmails = new Set(
      [...accounts, ...records].map((record) => record.email.toLowerCase()),
    );
    const typedNumbers = rows
      .map((row) => row.values.staffNumber)
      .filter((value) => value !== '');
    const takenStaffNumbers = new Set(
      typedNumbers.length === 0
        ? []
        : (
            await this.employees
              .find({ staffNumber: { $in: typedNumbers } })
              .collation(insensitive)
              .select('staffNumber')
              .lean()
              .exec()
          )
            .map((employee) => employee.staffNumber ?? '')
            .filter((value) => value !== '')
            .map((value) => value.toUpperCase()),
    );

    const roleOf = new Map<string, Role>();
    if (active.length > 0) {
      const staffAccounts = await this.users
        .find({ _id: { $in: active.map((employee) => employee.userId) } })
        .select('role')
        .lean()
        .exec();
      for (const account of staffAccounts) {
        roleOf.set(String(account._id), account.role);
      }
    }

    const managers = new Map<string, { nodeKey: string; name: string }>();
    const links = new Map<string, string | null>();
    for (const employee of active) {
      const nodeKey = `id:${String(employee._id)}`;
      links.set(
        nodeKey,
        employee.managerId ? `id:${String(employee.managerId)}` : null,
      );
      if (roleOf.get(String(employee.userId)) === Role.EMPLOYEE) {
        managers.set(employee.email.toLowerCase(), {
          nodeKey,
          name: `${employee.firstName} ${employee.lastName}`.trim(),
        });
      }
    }

    return {
      departments,
      defaultDepartment: departments[0] ?? 'General',
      takenEmails,
      takenStaffNumbers,
      managers,
      links,
    };
  }

  private assertMayWriteSalaries(rows: ImportRow[], actor: JwtPayload) {
    const carriesSalary = rows.some((row) => row.values.basicSalary !== 0);
    if (carriesSalary && !hasPermission(actor, AdminPermission.VIEW_SALARIES)) {
      throw new BadRequestException(
        'Your admin account does not have permission to change salaries, and this sheet carries basic salaries. Remove the Basic salary column and upload it again.',
      );
    }
  }

  /** A duplicate email that appeared since the preview is the likely failure. */
  private explain(error: unknown) {
    if (
      typeof error === 'object' &&
      error !== null &&
      (error as { code?: number }).code === 11000
    ) {
      return new ConflictException(
        'One of these emails was taken while you were reviewing, so nothing was imported. Look at the sheet again.',
      );
    }
    return error;
  }
}

function toRowView(row: ImportRow): ImportRowView {
  return {
    rowNumber: row.rowNumber,
    values: row.values,
    errors: row.errors,
  };
}

function summarise(rows: ImportRow[]) {
  const blocked = rows.filter((row) => row.errors.length > 0).length;
  return { rows: rows.length, ready: rows.length - blocked, blocked };
}

/** A row as the employee it becomes, with its manager already resolved. */
function toImportedEmployee(
  row: ImportRow,
  context: ImportContext,
  fileNames: Map<string, string>,
): ImportedEmployee {
  const manager = row.values.managerEmail
    ? context.managers.get(row.values.managerEmail)
    : undefined;

  return {
    firstName: row.values.firstName,
    lastName: row.values.lastName,
    email: row.values.email,
    phone: row.values.phone,
    position: row.values.position,
    department: row.values.department,
    joinDate: row.values.joinDate,
    basicSalary: row.values.basicSalary,
    managerEmail: row.values.managerEmail,
    managerId: manager ? manager.nodeKey.replace(/^id:/, '') : null,
    managerName:
      manager?.name ?? fileNames.get(row.values.managerEmail) ?? null,
    ...(row.values.staffNumber ? { staffNumber: row.values.staffNumber } : {}),
  };
}

/** The name of every row in the sheet, by email, for the manager column. */
function namesOf(rows: ImportRow[]) {
  return new Map(
    rows.map((row) => [
      row.values.email,
      `${row.values.firstName} ${row.values.lastName}`.trim(),
    ]),
  );
}
