/**
 * How a payroll run charges the days someone checked in late. The minutes
 * themselves come from the attendance records; this says what they cost.
 */
export enum LatenessPolicy {
  /** Late days cost nothing. */
  NONE = 'NONE',
  /** Each late day costs a fixed number of days of pay. */
  PER_LATE_DAY = 'PER_LATE_DAY',
  /** The minutes late are charged pro rata at the daily rate. */
  PRORATED = 'PRORATED',
}

export const LATENESS_POLICIES: readonly LatenessPolicy[] = [
  LatenessPolicy.NONE,
  LatenessPolicy.PER_LATE_DAY,
  LatenessPolicy.PRORATED,
];
