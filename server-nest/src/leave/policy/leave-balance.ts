import { LeaveStatus } from '../../common/enums/leave-status.enum.js';
import { LeaveType } from '../../common/enums/leave-type.enum.js';
import {
  addMonthsUtc,
  completedYears,
  rangesOverlap,
  workingDaysByYear,
  type DateRange,
} from './leave-calendar.js';
import type { LeavePolicy } from './leave-policy.js';

export interface LeaveRecord extends DateRange {
  type: LeaveType;
  status: LeaveStatus;
}

export type LeaveTier = 'first-year' | 'standard' | 'senior';

export interface LeaveUsage {
  year: number;
  tier: LeaveTier | null;
  entitlement: number;
  /** Days that moved in from the year before. */
  carriedIn: number;
  taken: number;
  pending: number;
  remaining: number;
  casual: { limit: number; taken: number; pending: number; remaining: number };
  sickTaken: number;
}

export interface LeaveAllowanceView {
  days: number;
  reason: string;
  setBy: string;
  setAt: string;
}

export interface LeaveBalance extends LeaveUsage {
  annualAvailableFrom: string;
  annualAvailable: boolean;
  /** The allowance an admin fixed for the year, when there is one. */
  allowance: LeaveAllowanceView | null;
}

export interface LeaveRequestInput extends DateRange {
  type: LeaveType;
}

export interface BookingContext {
  joinDate: Date;
  existing: readonly LeaveRecord[];
  policy: LeavePolicy;
  allowanceFor?: (year: number) => LeaveAllowanceView | null;
}

interface UsageInput {
  joinDate: Date;
  year: number;
  leaves: readonly LeaveRecord[];
  policy: LeavePolicy;
  allowance?: LeaveAllowanceView | null;
}

interface BalanceInput extends UsageInput {
  today: Date;
}

const DEDUCTED_TYPES: readonly LeaveType[] = [
  LeaveType.ANNUAL,
  LeaveType.CASUAL,
];
const CASUAL_ONLY: readonly LeaveType[] = [LeaveType.CASUAL];
const SICK_ONLY: readonly LeaveType[] = [LeaveType.SICK];
const APPROVED_ONLY: readonly LeaveStatus[] = [LeaveStatus.APPROVED];
const PENDING_ONLY: readonly LeaveStatus[] = [LeaveStatus.PENDING];
const BOOKED: readonly LeaveStatus[] = [
  LeaveStatus.APPROVED,
  LeaveStatus.PENDING,
];

const dayWord = (count: number) => (count === 1 ? 'day' : 'days');

function daysInYear(
  leaves: readonly LeaveRecord[],
  year: number,
  types: readonly LeaveType[],
  statuses: readonly LeaveStatus[],
  policy: LeavePolicy,
) {
  let total = 0;

  for (const leave of leaves) {
    if (!types.includes(leave.type) || !statuses.includes(leave.status))
      continue;
    total += workingDaysByYear(leave, policy).get(year) ?? 0;
  }

  return total;
}

export function tierFor(
  joinDate: Date,
  year: number,
  policy: LeavePolicy,
): LeaveTier | null {
  if (joinDate.getUTCFullYear() > year) return null;

  const years = completedYears(joinDate, new Date(Date.UTC(year, 11, 31)));
  if (years >= policy.seniorAfterYears) return 'senior';

  return years >= 1 ? 'standard' : 'first-year';
}

function fullEntitlement(tier: LeaveTier | null, policy: LeavePolicy) {
  switch (tier) {
    case 'senior':
      return policy.annualSenior;
    case 'standard':
      return policy.annualStandard;
    case 'first-year':
      return policy.annualFirstYear;
    default:
      return 0;
  }
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * The year's entitlement, pro-rated by the part of the year the employee was
 * there for. Only the year someone joins is partial; every year after it is
 * whole.
 */
export function entitlementFor(
  tier: LeaveTier | null,
  policy: LeavePolicy,
  joinDate: Date,
  year: number,
) {
  const full = fullEntitlement(tier, policy);
  if (joinDate.getUTCFullYear() !== year) return full;

  const yearStart = Date.UTC(year, 0, 1);
  const nextYear = Date.UTC(year + 1, 0, 1);
  const first = Math.max(joinDate.getTime(), yearStart);
  const worked = Math.ceil((nextYear - first) / DAY_MS);

  return Math.round((full * worked) / ((nextYear - yearStart) / DAY_MS));
}

/** What the year before leaves for this one, when carrying is on. */
function carriedInto(
  joinDate: Date,
  year: number,
  leaves: readonly LeaveRecord[],
  policy: LeavePolicy,
) {
  if (!policy.carryOver.enabled) return 0;
  if (year <= joinDate.getUTCFullYear()) return 0;

  const before = year - 1;
  const entitlement = entitlementFor(
    tierFor(joinDate, before, policy),
    policy,
    joinDate,
    before,
  );
  const used = daysInYear(leaves, before, DEDUCTED_TYPES, BOOKED, policy);

  return Math.min(Math.max(entitlement - used, 0), policy.carryOver.maxDays);
}

export function summarizeUsage({
  joinDate,
  year,
  leaves,
  policy,
  allowance = null,
}: UsageInput): LeaveUsage {
  const tier = tierFor(joinDate, year, policy);
  const carriedIn = allowance ? 0 : carriedInto(joinDate, year, leaves, policy);
  const entitlement = allowance
    ? allowance.days
    : entitlementFor(tier, policy, joinDate, year) + carriedIn;
  const taken = daysInYear(leaves, year, DEDUCTED_TYPES, APPROVED_ONLY, policy);
  const pending = daysInYear(
    leaves,
    year,
    DEDUCTED_TYPES,
    PENDING_ONLY,
    policy,
  );
  const casualTaken = daysInYear(
    leaves,
    year,
    CASUAL_ONLY,
    APPROVED_ONLY,
    policy,
  );
  const casualPending = daysInYear(
    leaves,
    year,
    CASUAL_ONLY,
    PENDING_ONLY,
    policy,
  );

  return {
    year,
    tier,
    entitlement,
    carriedIn,
    taken,
    pending,
    remaining: entitlement - taken - pending,
    casual: {
      limit: policy.casualPerYear,
      taken: casualTaken,
      pending: casualPending,
      remaining: policy.casualPerYear - casualTaken - casualPending,
    },
    sickTaken: daysInYear(leaves, year, SICK_ONLY, APPROVED_ONLY, policy),
  };
}

export function computeBalance({
  today,
  allowance = null,
  ...usage
}: BalanceInput): LeaveBalance {
  const availableFrom = addMonthsUtc(
    usage.joinDate,
    usage.policy.annualWaitingMonths,
  );
  return {
    ...summarizeUsage({ ...usage, allowance }),
    annualAvailableFrom: availableFrom.toISOString(),
    annualAvailable: availableFrom.getTime() <= today.getTime(),
    allowance,
  };
}

export function findBookingProblem(
  request: LeaveRequestInput,
  { joinDate, existing, policy, allowanceFor }: BookingContext,
): string | null {
  const daysByYear = workingDaysByYear(request, policy);
  const totalDays = [...daysByYear.values()].reduce(
    (sum, days) => sum + days,
    0,
  );

  if (totalDays === 0) return 'The selected dates contain no working days';

  const booked = existing.filter((leave) => BOOKED.includes(leave.status));
  if (booked.some((leave) => rangesOverlap(leave, request))) {
    return 'These dates overlap with another leave request';
  }

  if (request.type === LeaveType.ANNUAL) {
    const availableFrom = addMonthsUtc(joinDate, policy.annualWaitingMonths);
    if (request.startDate.getTime() < availableFrom.getTime()) {
      return `Annual leave becomes available after ${policy.annualWaitingMonths} months of service (from ${availableFrom.toISOString().slice(0, 10)})`;
    }
  }

  if (
    request.type === LeaveType.CASUAL &&
    totalDays > policy.casualMaxPerRequest
  ) {
    return `Casual leave is limited to ${policy.casualMaxPerRequest} working days per request`;
  }

  if (request.type === LeaveType.SICK) return null;

  for (const [year, days] of daysByYear) {
    const usage = summarizeUsage({
      joinDate,
      year,
      leaves: booked,
      policy,
      allowance: allowanceFor?.(year) ?? null,
    });

    if (days > usage.remaining) {
      return `Not enough leave balance in ${year}: requested ${days} working ${dayWord(days)}, ${Math.max(0, usage.remaining)} available`;
    }
    if (request.type === LeaveType.CASUAL && days > usage.casual.remaining) {
      return `Casual leave limit reached for ${year}: ${Math.max(0, usage.casual.remaining)} of ${usage.casual.limit} days left`;
    }
  }

  return null;
}
