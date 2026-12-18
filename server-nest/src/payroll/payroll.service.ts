import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model, Types } from 'mongoose';
import { Attendance } from '../attendance/schemas/attendance.schema.js';
import { AuditService } from '../audit/audit.service.js';
import { AuditAction } from '../audit/audit.types.js';
import type { JwtPayload } from '../auth/strategies/jwt.strategy.js';
import { CompanySettingsService } from '../company-settings/company-settings.service.js';
import { EmployeesService } from '../employees/employees.service.js';
import { Employee } from '../employees/schemas/employee.schema.js';
import { HolidaysService } from '../holidays/holidays.service.js';
import { payslipIssuedContent } from '../notifications/notification-content.js';
import { NotificationPublisher } from '../notifications/notification-publisher.service.js';
import { Payslip } from '../payslips/schemas/payslip.schema.js';
import { SalariesService } from '../salaries/salaries.service.js';
import { isDuplicateKeyError } from '../common/utils/mongo-errors.js';
import type { PayrollQueryDto } from './dto/payroll-query.dto.js';
import type { RunPayrollDto } from './dto/run-payroll.dto.js';
import {
  calculatePay,
  monthRange,
  paidDaysIn,
  periodLabel,
  periodName,
  rulesFromSettings,
  skipReasonFor,
  tallyAttendance,
  type AttendanceRow,
  type MonthPeriod,
  type PayrollRules,
  type PayslipLine,
} from './payroll-rules.js';
import type { PayrollLine, PayrollTotals } from './payroll.types.js';

/** A payslip the next run will write, ready for one batched insert. */
export interface PlannedPayslip {
  employeeId: Types.ObjectId;
  /** The number the payslip keeps, whatever the employee's number becomes. */
  staffNumber: string;
  month: number;
  year: number;
  basicSalary: number;
  paidBasicSalary: number;
  paidDays: number;
  basisDays: number;
  allowances: number;
  deductions: number;
  netSalary: number;
  absenceDeduction: number;
  latenessDeduction: number;
  absentDays: number;
  lateDays: number;
  lateMinutes: number;
  earningLines: PayslipLine[];
  deductionLines: PayslipLine[];
  source: 'payroll-run';
}

export interface PayrollPlan {
  period: MonthPeriod;
  companyName: string;
  rules: PayrollRules;
  lines: PayrollLine[];
  totals: PayrollTotals;
  /** The payslips a run would write, one per ready line. */
  pending: PlannedPayslip[];
  /** The user account behind each pending payslip, for the notification. */
  recipients: Map<string, string>;
}

interface IssuedPayslip {
  _id: unknown;
  employeeId: unknown;
  basicSalary: number;
  paidBasicSalary?: number | null;
  paidDays?: number | null;
  basisDays?: number | null;
  allowances: number;
  deductions: number;
  netSalary: number;
  absenceDeduction?: number;
  latenessDeduction?: number;
  absentDays?: number;
  lateDays?: number;
  lateMinutes?: number;
  earningLines?: PayslipLine[];
  deductionLines?: PayslipLine[];
}

/**
 * The monthly payroll run. A run reads the month's attendance once, prices
 * every employee in memory and writes the payslips in one insert, so the work
 * is a handful of queries whatever the head count.
 *
 * Running the same month twice is safe: an employee who already has a payslip
 * for it is left alone, because the payslip is the decided record. A decided
 * payslip is never overwritten by a later run.
 */
@Injectable()
export class PayrollService {
  private readonly logger = new Logger(PayrollService.name);

  constructor(
    @InjectModel(Employee.name) private readonly employeeModel: Model<Employee>,
    @InjectModel(Attendance.name)
    private readonly attendanceModel: Model<Attendance>,
    @InjectModel(Payslip.name) private readonly payslipModel: Model<Payslip>,
    private readonly employees: EmployeesService,
    private readonly salaries: SalariesService,
    private readonly settings: CompanySettingsService,
    private readonly holidays: HolidaysService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationPublisher,
  ) {}

  async preview(query: PayrollQueryDto) {
    const plan = await this.plan(query);

    return {
      month: plan.period.month,
      year: plan.period.year,
      period: periodLabel(plan.period),
      name: periodName(plan.period),
      companyName: plan.companyName,
      rules: plan.rules,
      lines: plan.lines,
      totals: plan.totals,
    };
  }

  /** Writes the month's payslips, leaving every decided payslip untouched. */
  async run(dto: RunPayrollDto, actor: JwtPayload) {
    const plan = await this.plan(dto);
    const docs = plan.pending;

    if (docs.length === 0) {
      return {
        success: true,
        period: periodLabel(plan.period),
        name: periodName(plan.period),
        created: 0,
        alreadyIssued: plan.totals.issued,
        skipped: plan.totals.skipped,
      };
    }

    const created = await this.insert(docs);
    const recipientIds = docs
      .filter((doc) => created.employeeIds.has(String(doc.employeeId)))
      .map((doc) => plan.recipients.get(String(doc.employeeId)))
      .filter((userId): userId is string => Boolean(userId));

    await this.audit.recordBestEffort({
      action: AuditAction.PAYROLL_RUN,
      actor,
      targetLabel: `Payroll ${periodLabel(plan.period)}`,
      changes: [
        { field: 'created', from: 0, to: created.count },
        { field: 'alreadyIssued', from: 0, to: plan.totals.issued },
        { field: 'skipped', from: 0, to: plan.totals.skipped },
      ],
    });

    if (recipientIds.length > 0) {
      try {
        await this.notifications.notify(
          recipientIds,
          payslipIssuedContent(periodLabel(plan.period)),
        );
      } catch (error) {
        // The payslips exist; a lost notification is not worth failing the run.
        this.logger.warn(
          `Payroll for ${periodLabel(plan.period)} wrote payslips but could not notify them: ${String(error)}`,
        );
      }
    }

    return {
      success: true,
      period: periodLabel(plan.period),
      name: periodName(plan.period),
      created: created.count,
      alreadyIssued: plan.totals.issued,
      skipped: plan.totals.skipped,
    };
  }

  /** Everything the preview, the run and the export share. */
  async plan(period: MonthPeriod): Promise<PayrollPlan> {
    const [settings, holidays] = await Promise.all([
      this.settings.get(),
      this.holidays.calendar(),
    ]);
    const rules = rulesFromSettings(settings, { period, holidays });
    const { start, end } = monthRange(period);

    const [employees, attendance] = await Promise.all([
      this.employeeModel
        .find({ isDeleted: { $ne: true } })
        .select(
          'firstName lastName staffNumber position department employmentStatus joinDate userId email',
        )
        .lean()
        .exec(),
      this.attendanceModel
        .find({ date: { $gte: start, $lt: end } })
        .select('employeeId status checkIn')
        .lean()
        .exec(),
    ]);

    const staffNumbers = await this.employees.ensureStaffNumbers(employees);
    const numberOf = (id: unknown) => staffNumbers.get(String(id)) ?? '';
    const employeeIds = employees.map((employee) => employee._id);
    const [salaries, issued] = await Promise.all([
      this.salaries.mapForEmployees(employeeIds),
      this.payslipModel
        .find({ month: period.month, year: period.year })
        .select(
          'employeeId basicSalary allowances deductions netSalary absenceDeduction latenessDeduction absentDays lateDays lateMinutes earningLines deductionLines',
        )
        .lean()
        .exec(),
    ]);

    const attendanceByEmployee = groupAttendance(attendance);
    const issuedByEmployee = new Map(
      (issued as unknown as IssuedPayslip[]).map((payslip) => [
        String(payslip.employeeId),
        payslip,
      ]),
    );

    const lines: PayrollLine[] = [];
    const pending: PlannedPayslip[] = [];
    const recipients = new Map<string, string>();

    for (const employee of employees) {
      const id = String(employee._id);
      const salary = salaries.get(id);
      const issuedPayslip = issuedByEmployee.get(id);
      const base = {
        employeeId: id,
        staffNumber: numberOf(employee._id),
        firstName: employee.firstName,
        lastName: employee.lastName,
        position: employee.position,
        department: employee.department ?? null,
      };

      if (issuedPayslip) {
        lines.push({
          ...base,
          status: 'issued',
          skipReason: null,
          payslipId: String(issuedPayslip._id),
          ...storedAmounts(issuedPayslip),
        });
        continue;
      }

      const skipReason = skipReasonFor(employee, period);
      if (skipReason) {
        lines.push({
          ...base,
          status: 'skipped',
          skipReason,
          payslipId: null,
          basicSalary: 0,
          paidBasicSalary: 0,
          paidDays: 0,
          basisDays: rules.payrollDaysPerMonth,
          prorated: false,
          earnings: 0,
          allowances: 0,
          salaryDeductions: 0,
          absentDays: 0,
          lateDays: 0,
          lateMinutes: 0,
          absenceDeduction: 0,
          latenessDeduction: 0,
          deductions: 0,
          netSalary: 0,
          earningLines: [],
          deductionLines: [],
        });
        continue;
      }

      const tally = tallyAttendance(attendanceByEmployee.get(id) ?? [], rules);
      const pay = calculatePay(
        {
          basicSalary: salary?.basicSalary ?? 0,
          components: salary?.components ?? [],
          tally,
          paidDays: paidDaysIn(
            period,
            new Date(employee.joinDate),
            settings,
            { period, holidays },
          ),
        },
        rules,
      );

      lines.push({
        ...base,
        status: 'ready',
        skipReason: null,
        payslipId: null,
        basicSalary: pay.basicSalary,
        paidBasicSalary: pay.paidBasicSalary,
        paidDays: pay.paidDays,
        basisDays: pay.basisDays,
        prorated: pay.prorated,
        earnings: pay.earnings,
        allowances: pay.allowances,
        salaryDeductions: pay.salaryDeductions,
        absentDays: tally.absentDays,
        lateDays: tally.lateDays,
        lateMinutes: tally.lateMinutes,
        absenceDeduction: pay.absenceDeduction,
        latenessDeduction: pay.latenessDeduction,
        deductions: pay.deductions,
        netSalary: pay.netSalary,
        earningLines: pay.earningLines,
        deductionLines: pay.deductionLines,
      });

      pending.push({
        employeeId: employee._id,
        staffNumber: numberOf(employee._id),
        month: period.month,
        year: period.year,
        basicSalary: pay.basicSalary,
        paidBasicSalary: pay.paidBasicSalary,
        paidDays: pay.paidDays,
        basisDays: pay.basisDays,
        allowances: pay.allowances,
        deductions: pay.deductions,
        netSalary: pay.netSalary,
        absenceDeduction: pay.absenceDeduction,
        latenessDeduction: pay.latenessDeduction,
        absentDays: tally.absentDays,
        lateDays: tally.lateDays,
        lateMinutes: tally.lateMinutes,
        earningLines: pay.earningLines,
        deductionLines: pay.deductionLines,
        source: 'payroll-run',
      });
      recipients.set(id, String(employee.userId));
    }

    lines.sort((first, second) =>
      `${first.firstName} ${first.lastName}`.localeCompare(
        `${second.firstName} ${second.lastName}`,
      ),
    );

    return {
      period,
      companyName: settings.companyName,
      rules,
      lines,
      totals: totalsOf(lines),
      pending,
      recipients,
    };
  }

  /**
   * One insert for the whole run. The unique index on employee, month and year
   * is what keeps a double run from writing the same payslip twice.
   */
  private async insert(docs: PlannedPayslip[]) {
    try {
      const inserted = await this.payslipModel.insertMany(docs, {
        ordered: false,
      });

      return {
        count: inserted.length,
        employeeIds: new Set(
          inserted.map((payslip) => String(payslip.employeeId)),
        ),
      };
    } catch (error) {
      if (!isDuplicateKeyError(error)) throw error;

      const duplicates = writeErrorCount(error);
      this.logger.warn(
        `Payroll insert hit ${duplicates} payslip(s) another run had already written`,
      );

      return {
        count: Math.max(0, docs.length - duplicates),
        employeeIds: new Set<string>(),
      };
    }
  }
}

function groupAttendance(
  rows: ReadonlyArray<{ employeeId: unknown } & AttendanceRow>,
) {
  const grouped = new Map<string, AttendanceRow[]>();

  for (const row of rows) {
    const key = String(row.employeeId);
    const entry = { status: row.status, checkIn: row.checkIn };
    const list = grouped.get(key);
    if (list) list.push(entry);
    else grouped.set(key, [entry]);
  }

  return grouped;
}

/** A payslip that already exists is shown as decided, not recomputed. */
function storedAmounts(payslip: IssuedPayslip) {
  const deductions = payslip.deductions ?? 0;
  const absenceDeduction = payslip.absenceDeduction ?? 0;
  const latenessDeduction = payslip.latenessDeduction ?? 0;
  const lines = payslip.deductionLines ?? [];

  const paidBasicSalary = payslip.paidBasicSalary ?? payslip.basicSalary;

  return {
    basicSalary: payslip.basicSalary,
    paidBasicSalary,
    paidDays: payslip.paidDays ?? payslip.basisDays ?? 0,
    basisDays: payslip.basisDays ?? payslip.paidDays ?? 0,
    prorated: paidBasicSalary < payslip.basicSalary,
    earnings: payslip.allowances,
    allowances: payslip.allowances,
    salaryDeductions: round2(
      Math.max(0, deductions - absenceDeduction - latenessDeduction),
    ),
    absentDays: payslip.absentDays ?? 0,
    lateDays: payslip.lateDays ?? 0,
    lateMinutes: payslip.lateMinutes ?? 0,
    absenceDeduction,
    latenessDeduction,
    deductions,
    netSalary: payslip.netSalary,
    earningLines: payslip.earningLines ?? [],
    deductionLines:
      lines.length > 0
        ? lines
        : deductions > 0
          ? [
              {
                label: 'Deductions on record',
                detail: 'Recorded on the salary',
                amount: deductions,
              },
            ]
          : [],
  };
}

function totalsOf(lines: PayrollLine[]): PayrollTotals {
  const counted = lines.filter((line) => line.status !== 'skipped');

  return {
    employees: lines.length,
    ready: lines.filter((line) => line.status === 'ready').length,
    issued: lines.filter((line) => line.status === 'issued').length,
    skipped: lines.filter((line) => line.status === 'skipped').length,
    deductions: round2(counted.reduce((sum, line) => sum + line.deductions, 0)),
    netSalary: round2(counted.reduce((sum, line) => sum + line.netSalary, 0)),
  };
}

function round2(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/** How many documents a bulk insert refused because they already existed. */
function writeErrorCount(error: unknown) {
  const writeErrors = (error as { writeErrors?: unknown[] }).writeErrors;
  return Array.isArray(writeErrors) ? writeErrors.length : 0;
}
