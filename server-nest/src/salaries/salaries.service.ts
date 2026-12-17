import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { ClientSession, Model, Types } from 'mongoose';
import {
  componentsFromTotals,
  componentTotals,
  resolveComponents,
  roundMoney,
  type ResolvedSalaryComponent,
  type SalaryComponent,
} from './salary-components.js';
import { Salary } from './schemas/salary.schema.js';

/** What a caller may write on a salary record. */
export interface SalaryAmounts {
  basicSalary?: number;
  components?: SalaryComponent[];
}

/** A stored salary as the rest of the app reads it. */
export interface SalaryView {
  basicSalary: number;
  /** The salary's lines, each with the money it comes to on this basic salary. */
  components: ResolvedSalaryComponent[];
  /** What the earning components add up to. */
  earnings: number;
  /**
   * The same figure under its old name, for the screens and reports written
   * before salaries had named components.
   */
  allowances: number;
  /** What the deduction components add up to, before any absence or lateness. */
  deductions: number;
  netSalary: number;
  updatedAt: Date | null;
}

interface StoredSalary {
  basicSalary?: number;
  components?: SalaryComponent[];
  allowances?: number;
  deductions?: number;
  updatedAt?: Date;
}

/**
 * The components a stored salary stands for. A record written before
 * components existed keeps its allowances and deductions as the two lines they
 * always were, so its net pay is unchanged and no boot-time migration is
 * needed to read it.
 */
export function componentsOf(salary: StoredSalary | null): SalaryComponent[] {
  const stored = salary?.components ?? [];
  if (stored.length > 0) return stored;

  return componentsFromTotals(salary?.allowances ?? 0, salary?.deductions ?? 0);
}

export function toSalaryView(salary: StoredSalary | null): SalaryView {
  const basicSalary = roundMoney(salary?.basicSalary ?? 0);
  const components = resolveComponents(basicSalary, componentsOf(salary));
  const totals = componentTotals(components);

  return {
    basicSalary,
    components,
    earnings: totals.earnings,
    allowances: totals.earnings,
    deductions: totals.deductions,
    netSalary: roundMoney(basicSalary + totals.earnings - totals.deductions),
    updatedAt: salary?.updatedAt ?? null,
  };
}

@Injectable()
export class SalariesService {
  constructor(
    @InjectModel(Salary.name) private readonly salaryModel: Model<Salary>,
  ) {}

  async getForEmployee(employeeId: string | Types.ObjectId) {
    const salary = await this.salaryModel.findOne({ employeeId }).lean().exec();
    return toSalaryView(salary);
  }

  async mapForEmployees(employeeIds: Array<string | Types.ObjectId>) {
    const salaries = await this.salaryModel
      .find({ employeeId: { $in: employeeIds } })
      .lean()
      .exec();

    return new Map(
      salaries.map(
        (salary) => [String(salary.employeeId), toSalaryView(salary)] as const,
      ),
    );
  }

  /**
   * Writes the figures a caller gave and leaves the rest alone. Writing
   * components clears the two legacy totals, so one salary never carries both
   * shapes and the components are what every screen reads.
   */
  async upsert(
    employeeId: string | Types.ObjectId,
    amounts: SalaryAmounts,
    session?: ClientSession,
  ) {
    const set: Record<string, unknown> = {};
    const unset: Record<string, ''> = {};

    if (amounts.basicSalary !== undefined) {
      set.basicSalary = amounts.basicSalary;
    }
    if (amounts.components !== undefined) {
      set.components = amounts.components;
      unset.allowances = '';
      unset.deductions = '';
    }

    if (Object.keys(set).length === 0) return;

    await this.salaryModel
      .updateOne(
        { employeeId },
        {
          $set: set,
          ...(Object.keys(unset).length > 0 ? { $unset: unset } : {}),
        },
        { upsert: true, session },
      )
      .exec();
  }
}
