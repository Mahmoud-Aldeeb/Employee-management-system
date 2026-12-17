import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import type { Connection, Model } from 'mongoose';
import { describeValues } from '../audit/audit-diff.js';
import { AuditAction } from '../audit/audit.types.js';
import { AuditService } from '../audit/audit.service.js';
import { hasPermission } from '../auth/admin-access.js';
import type { JwtPayload } from '../auth/strategies/jwt.strategy.js';
import { AdminPermission } from '../common/enums/admin-permission.enum.js';
import { Role } from '../common/enums/role.enum.js';
import {
  createdAtOf,
  cursorClause,
  pageSort,
  slicePage,
} from '../common/pagination/cursor.js';
import { allOf, type MongoFilter } from '../common/pagination/mongo-filter.js';
import type {
  PageQueryDto,
  SearchablePageQueryDto,
} from '../common/pagination/page-query.dto.js';
import { isDuplicateKeyError } from '../common/utils/mongo-errors.js';
import { withTransaction } from '../common/utils/with-transaction.js';
import { CompanySettingsService } from '../company-settings/company-settings.service.js';
import { fullName } from '../employees/employee-name.js';
import { EmployeesService } from '../employees/employees.service.js';
import type { Employee } from '../employees/schemas/employee.schema.js';
import { periodName } from '../payroll/payroll-rules.js';
import { SalariesService } from '../salaries/salaries.service.js';
import { CreatePayslipDto } from './dto/create-payslip.dto.js';
import {
  buildPayslipPdf,
  unprintableValues,
  type PayslipPdfInput,
} from './payslip-pdf.js';
import { Payslip } from './schemas/payslip.schema.js';
import { payslipIssuedContent } from '../notifications/notification-content.js';
import { NotificationPublisher } from '../notifications/notification-publisher.service.js';

type PopulatedEmployee = Employee & { _id: unknown };

/** `payslip-sara-ali-11-2026.pdf`, with nothing a header could choke on. */
function pdfFileName(employee: Employee, month: number, year: number) {
  const slug = `${employee.firstName}-${employee.lastName}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);

  return `payslip-${slug || 'employee'}-${String(month).padStart(2, '0')}-${year}.pdf`;
}

@Injectable()
export class PayslipsService {
  constructor(
    @InjectModel(Payslip.name) private readonly payslipModel: Model<Payslip>,
    @InjectConnection() private readonly connection: Connection,
    private readonly employees: EmployeesService,
    private readonly salaries: SalariesService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationPublisher,
    private readonly settings: CompanySettingsService,
  ) {}

  async create(dto: CreatePayslipDto, actor: JwtPayload) {
    const employee = await this.employees.findInScope(
      dto.employeeId,
      actor.email,
    );
    if (!employee) throw new NotFoundException('Employee not found');

    const salary = await this.salaries.getForEmployee(employee._id);
    const basicSalary = dto.basicSalary ?? salary.basicSalary;
    const allowances = dto.allowances ?? salary.allowances ?? 0;
    const deductions = dto.deductions ?? salary.deductions ?? 0;
    const netSalary = basicSalary + allowances - deductions;
    const period = `${String(dto.month).padStart(2, '0')}/${dto.year}`;

    try {
      const payslip = await withTransaction(
        this.connection,
        async (session) => {
          const [created] = await this.payslipModel.create(
            [
              {
                employeeId: employee._id,
                month: dto.month,
                year: dto.year,
                basicSalary,
                allowances,
                deductions,
                netSalary,
                source: 'manual',
                deductionLines:
                  deductions > 0
                    ? [
                        {
                          label: 'Deductions on record',
                          detail: 'Entered with the payslip',
                          amount: deductions,
                        },
                      ]
                    : [],
              },
            ],
            { session },
          );
          await this.audit.record(
            {
              action: AuditAction.PAYSLIP_CREATED,
              actor,
              targetId: created._id,
              targetLabel: `${fullName(employee)} - ${period}`,
              changes: describeValues({
                month: dto.month,
                year: dto.year,
                basicSalary,
                allowances,
                deductions,
                netSalary,
              }),
            },
            session,
          );
          await this.notifications.notify(
            [employee.userId],
            payslipIssuedContent(period),
            session,
          );
          return created;
        },
      );
      return { success: true, data: payslip };
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        throw new BadRequestException(
          'A payslip for this employee and month already exists',
        );
      }
      throw error;
    }
  }

  async findAll(user: JwtPayload, query: SearchablePageQueryDto) {
    return this.page(await this.scopeFor(user, query.search), query);
  }

  /**
   * Every payslip the list would show, for the spreadsheet export: the same
   * scope and the same search, newest first, without paging. The sheet holds
   * all of them, the way the payroll export holds every employee of a month.
   */
  async exportRows(user: JwtPayload, query: SearchablePageQueryDto) {
    const found = await this.payslipModel
      .find(await this.scopeFor(user, query.search))
      .populate<{ employeeId: PopulatedEmployee | null }>('employeeId')
      .sort(pageSort('createdAt'))
      .lean()
      .exec();

    return found.map((payslip) => ({
      employee: payslip.employeeId,
      month: payslip.month,
      year: payslip.year,
      basicSalary: payslip.basicSalary,
      allowances: payslip.allowances,
      deductions: payslip.deductions,
      netSalary: payslip.netSalary,
    }));
  }

  /**
   * What the list may show: every payslip for an admin who may see salaries,
   * otherwise the signed-in employee's own.
   */
  private async scopeFor(
    user: JwtPayload,
    search: string | undefined,
  ): Promise<MongoFilter> {
    if (this.seesEveryPayslip(user)) {
      const term = search?.trim();
      const matches = term
        ? await this.employees.findIdsByName(term, user.email)
        : null;

      return allOf(
        { employeeId: { $in: await this.employees.idsInScope(user.email) } },
        matches ? { employeeId: { $in: matches } } : null,
      );
    }

    const employee = await this.employees.findByUserId(user.id);
    if (!employee) {
      if (user.role === Role.ADMIN) {
        throw new ForbiddenException(
          'Your admin account does not have permission to view payslips.',
        );
      }
      throw new NotFoundException('Employee not found');
    }

    return { employeeId: employee._id };
  }

  private seesEveryPayslip(user: JwtPayload) {
    return (
      user.role === Role.ADMIN &&
      hasPermission(user, AdminPermission.VIEW_SALARIES)
    );
  }

  async findOne(id: string, user: JwtPayload) {
    const payslip = await this.payslipModel
      .findOne({
        _id: id,
        employeeId: { $in: await this.employees.idsInScope(user.email) },
      })
      .populate<{ employeeId: PopulatedEmployee | null }>('employeeId')
      .lean()
      .exec();
    if (!payslip) throw new NotFoundException('Payslip not found');

    if (!this.seesEveryPayslip(user)) {
      const employee = await this.employees.findByUserId(user.id);
      const isOwner =
        !!employee &&
        !!payslip.employeeId &&
        String(payslip.employeeId._id) === String(employee._id);
      if (!isOwner) throw new NotFoundException('Payslip not found');
    }

    return {
      ...payslip,
      id: String(payslip._id),
      employee: payslip.employeeId,
    };
  }

  /**
   * The payslip as a PDF file. Whoever may read the payslip may download it,
   * so an employee can keep their own copy without any payroll permission.
   */
  async pdf(id: string, user: JwtPayload) {
    const payslip = await this.findOne(id, user);
    const employee = payslip.employee as PopulatedEmployee | null;
    if (!employee) throw new NotFoundException('Payslip not found');

    const settings = await this.settings.forEmail(user.email);
    const input: PayslipPdfInput = {
      companyName: settings.companyName,
      currency: settings.currency,
      periodName: periodName({ month: payslip.month, year: payslip.year }),
      employee: {
        firstName: employee.firstName,
        lastName: employee.lastName,
        position: employee.position,
        department: employee.department ?? null,
        email: employee.email,
      },
      pay: {
        basicSalary: payslip.basicSalary,
        allowances: payslip.allowances,
        deductions: payslip.deductions,
        netSalary: payslip.netSalary,
        deductionLines: payslip.deductionLines ?? [],
      },
      generatedAt: new Date(),
    };

    // The file uses the standard PDF faces, which cannot draw Arabic. Sending
    // question marks where a name belongs would be worse than saying so: the
    // payslip page prints the same slip with the system fonts instead.
    const unprintable = unprintableValues(input);
    if (unprintable.length > 0) {
      throw new BadRequestException(
        `The downloaded PDF cannot print "${unprintable[0]}", which is not Latin text, so it would come out as question marks. Open the payslip and use Print, then choose Save as PDF.`,
      );
    }

    return {
      buffer: buildPayslipPdf(input),
      filename: pdfFileName(employee, payslip.month, payslip.year),
    };
  }

  private async page(scope: MongoFilter, query: PageQueryDto) {
    const [found, total] = await Promise.all([
      this.payslipModel
        .find(allOf(scope, cursorClause('createdAt', query.cursor)))
        .populate<{ employeeId: PopulatedEmployee | null }>('employeeId')
        .sort(pageSort('createdAt'))
        .limit(query.limit + 1)
        .lean()
        .exec(),
      query.cursor
        ? Promise.resolve(undefined)
        : this.payslipModel.countDocuments(scope).exec(),
    ]);
    const { rows, nextCursor } = slicePage(found, query.limit, createdAtOf);

    const data = rows.map((payslip) => ({
      ...payslip,
      id: String(payslip._id),
      employee: payslip.employeeId,
      employeeId: payslip.employeeId ? String(payslip.employeeId._id) : null,
    }));

    return { data, nextCursor, ...(total === undefined ? {} : { total }) };
  }
}
