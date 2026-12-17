import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model, Types } from 'mongoose';
import { Salary } from '../salaries/schemas/salary.schema.js';
import {
  componentsFromTotals,
  type SalaryComponent,
} from '../salaries/salary-components.js';

/** Where the note that says the migration is over lives. */
const MIGRATIONS = 'migrations';
const MARKER = 'salary-components-v1';

/** How long the migration may hold the process; a slow database retries later. */
const BUDGET_MS = 20_000;

interface LegacySalary {
  _id: Types.ObjectId;
  basicSalary?: number;
  allowances?: number;
  deductions?: number;
}

/**
 * A salary used to be three figures: basic, allowances and deductions. It is
 * now a basic salary plus named components, so insurance, tax and a loan each
 * have their own line on the payslip.
 *
 * A record written before the change already reads correctly, because the
 * salary view turns its two figures into the lines they stood for. This turns
 * them into stored components as well, so the admin can rename or split them
 * in the screens.
 *
 * It runs once per database and never on the way up: the server is listening
 * before it starts, a failure is logged and tried again on the next start, and
 * nothing here can keep the API from answering.
 */
@Injectable()
export class SalaryComponentsMigration {
  private readonly logger = new Logger(SalaryComponentsMigration.name);

  constructor(
    @InjectModel(Salary.name) private readonly salaries: Model<Salary>,
  ) {}

  /** Runs the migration in the background. It never throws and never blocks. */
  async start() {
    if (process.env.SALARY_COMPONENTS_MIGRATION === 'off') {
      this.logger.warn(
        'Salary components migration skipped because SALARY_COMPONENTS_MIGRATION=off',
      );
      return;
    }

    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const finished = await Promise.race([
        this.run().then(() => true),
        new Promise<boolean>((resolve) => {
          timer = setTimeout(() => resolve(false), BUDGET_MS);
        }),
      ]);
      if (!finished) {
        this.logger.warn(
          `Salary components migration did not finish in ${BUDGET_MS} ms; it will run again on the next start`,
        );
      }
    } catch (error) {
      this.logger.error(
        `Salary components migration stopped and will run again on the next start: ${describe(error)}`,
      );
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  /** The migration itself: safe to call again, and a no-op once it is done. */
  async run() {
    if (await this.isDone()) return 0;

    const converted = await this.convert();
    if (converted === null) return 0;

    await this.markDone();
    return converted;
  }

  /**
   * Every salary still stored as the two old figures becomes components. A
   * salary that already has components is left alone, so running this twice
   * changes nothing.
   */
  private async convert(): Promise<number | null> {
    let legacy: LegacySalary[];
    try {
      legacy = await this.salaries
        .find({ components: { $exists: false } })
        .select('_id basicSalary allowances deductions')
        .lean<LegacySalary[]>()
        .exec();
    } catch (error) {
      this.logger.warn(`Could not read the salaries: ${describe(error)}`);
      return null;
    }

    if (legacy.length === 0) return 0;

    let converted = 0;
    for (const salary of legacy) {
      const components = componentsFromTotals(
        salary.allowances ?? 0,
        salary.deductions ?? 0,
      );

      try {
        await this.salaries.collection.updateOne(
          { _id: salary._id },
          {
            $set: { components: components as SalaryComponent[] },
            $unset: { allowances: '', deductions: '' },
          },
        );
        converted += 1;
      } catch (error) {
        this.logger.warn(
          `Could not convert the salary ${String(salary._id)}: ${describe(error)}`,
        );
        return null;
      }
    }

    this.logger.log(
      `Turned ${converted} salary record(s) into named components`,
    );
    return converted;
  }

  private notes() {
    return this.salaries.db.collection<{ _id: string; at?: Date }>(MIGRATIONS);
  }

  private async isDone() {
    try {
      return (await this.notes().findOne({ _id: MARKER })) !== null;
    } catch (error) {
      this.logger.warn(`Could not read the migration note: ${describe(error)}`);
      return false;
    }
  }

  private async markDone() {
    try {
      await this.notes().updateOne(
        { _id: MARKER },
        { $set: { at: new Date() } },
        { upsert: true },
      );
    } catch (error) {
      this.logger.warn(
        `Could not write the migration note: ${describe(error)}`,
      );
    }
  }
}

function describe(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}
