/**
 * How a payroll run counts the days of a month. The daily rate is the salary
 * divided by that count, so the basis decides what an absent or a late day
 * costs.
 */
export enum PayrollMonthBasis {
  /** A month is a fixed number of days, 30 unless the company says otherwise. */
  FIXED_DAYS = 'FIXED_DAYS',
  /** A month is as many days as the company works in it. */
  WORKING_DAYS = 'WORKING_DAYS',
}

export const PAYROLL_MONTH_BASES: readonly PayrollMonthBasis[] = [
  PayrollMonthBasis.FIXED_DAYS,
  PayrollMonthBasis.WORKING_DAYS,
];
