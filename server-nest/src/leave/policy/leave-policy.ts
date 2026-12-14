export interface LeavePolicy {
  annualFirstYear: number;
  annualStandard: number;
  annualSenior: number;
  seniorAfterYears: number;
  annualWaitingMonths: number;
  casualPerYear: number;
  casualMaxPerRequest: number;
  weekendDays: readonly number[];
}

export const EGYPT_LEAVE_POLICY: LeavePolicy = {
  annualFirstYear: 15,
  annualStandard: 21,
  annualSenior: 30,
  seniorAfterYears: 10,
  annualWaitingMonths: 6,
  casualPerYear: 7,
  casualMaxPerRequest: 2,
  weekendDays: [5, 6],
};

/** The statutory policy with the company's own weekend days. */
export function leavePolicyFrom(company: {
  weekendDays: readonly number[];
}): LeavePolicy {
  return { ...EGYPT_LEAVE_POLICY, weekendDays: [...company.weekendDays] };
}

