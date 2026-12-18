import { describe, expect, it } from 'vitest';
import { DEFAULT_COMPANY_SETTINGS } from '../src/company-settings/company-settings.defaults.js';
import { AttendanceStatus } from '../src/common/enums/attendance-status.enum.js';
import { EmploymentStatus } from '../src/common/enums/employment-status.enum.js';
import { LatenessPolicy } from '../src/common/enums/lateness-policy.enum.js';
import { PayrollMonthBasis } from '../src/common/enums/payroll-month-basis.enum.js';
import { NO_HOLIDAYS } from '../src/holidays/holidays.rules.js';
import { SalaryComponentBasis } from '../src/common/enums/salary-component-basis.enum.js';
import { SalaryComponentKind } from '../src/common/enums/salary-component-kind.enum.js';
import {
  calculatePay,
  formatMoney,
  monthDays,
  monthRange,
  periodLabel,
  periodName,
  roundMoney,
  paidDaysIn,
  payrollDaysFor,
  rulesFromSettings,
  skipReasonFor,
  tallyAttendance,
  type PayrollRules,
} from '../src/payroll/payroll-rules.js';

const MONTH = { period: { month: 11, year: 2026 }, holidays: NO_HOLIDAYS };

const rules = (overrides: Partial<PayrollRules> = {}): PayrollRules => ({
  ...rulesFromSettings(DEFAULT_COMPANY_SETTINGS, MONTH),
  ...overrides,
});

const earning = (name: string, value: number) => ({
  name,
  kind: SalaryComponentKind.EARNING,
  basis: SalaryComponentBasis.FIXED,
  value,
});

const deduction = (name: string, value: number) => ({
  name,
  kind: SalaryComponentKind.DEDUCTION,
  basis: SalaryComponentBasis.FIXED,
  value,
});

const tally = (overrides = {}) => ({
  absentDays: 0,
  lateDays: 0,
  lateMinutes: 0,
  ...overrides,
});

/** 09:45 in Cairo, on a day the app keeps at UTC midnight. */
function at(hour: number, minute: number) {
  return new Date(Date.UTC(2026, 10, 3, hour - 2, minute));
}

describe('payroll rules', () => {
  it('keeps the arithmetic the app had before payroll runs existed', () => {
    const pay = calculatePay(
      {
        basicSalary: 5000,
        components: [earning('Allowances', 500), deduction('Deductions on record', 200)],
        tally: tally({ absentDays: 3, lateDays: 2, lateMinutes: 90 }),
      },
      rules(),
    );

    expect(pay.absenceDeduction).toBe(0);
    expect(pay.latenessDeduction).toBe(0);
    expect(pay.deductions).toBe(200);
    expect(pay.netSalary).toBe(5300);
    expect(pay.earningLines).toHaveLength(1);
    expect(pay.deductionLines).toHaveLength(1);
  });

  it('prices a percentage component against the basic salary', () => {
    const pay = calculatePay(
      {
        basicSalary: 8000,
        components: [
          earning('Housing allowance', 1000),
          {
            name: 'Social insurance',
            kind: SalaryComponentKind.DEDUCTION,
            basis: SalaryComponentBasis.PERCENT_OF_BASIC,
            value: 11,
          },
        ],
        tally: tally(),
      },
      rules(),
    );

    expect(pay.earnings).toBe(1000);
    expect(pay.salaryDeductions).toBe(880);
    expect(pay.deductions).toBe(880);
    expect(pay.netSalary).toBe(8120);
    expect(pay.deductionLines).toEqual([
      { label: 'Social insurance', detail: '11% of basic', amount: 880 },
    ]);
  });

  it('charges a day of absence at the daily rate the settings give', () => {
    const pay = calculatePay(
      {
        basicSalary: 6000,
        components: [earning('Allowances', 600), deduction('Social insurance', 300)],
        tally: tally({ absentDays: 2 }),
      },
      rules({ absencePayDays: 1, payrollDaysPerMonth: 30 }),
    );

    expect(pay.dailyRate).toBe(200);
    expect(pay.absenceDeduction).toBe(400);
    expect(pay.deductions).toBe(700);
    expect(pay.netSalary).toBe(5900);
    expect(pay.deductionLines.map((line) => line.label)).toEqual([
      'Social insurance',
      'Absence',
    ]);
    expect(pay.deductionLines[1].detail).toContain('2 days');
  });

  it('charges a late day as a share of a day', () => {
    const pay = calculatePay(
      {
        basicSalary: 6000,
        components: [],
        tally: tally({ lateDays: 3, lateMinutes: 135 }),
      },
      rules({
        latenessPolicy: LatenessPolicy.PER_LATE_DAY,
        latenessPayDays: 0.5,
      }),
    );

    expect(pay.latenessDeduction).toBe(300);
    expect(pay.netSalary).toBe(5700);
    expect(pay.deductionLines[0].detail).toContain('3 days late');
  });

  it('charges lateness pro rata against the length of the workday', () => {
    const pay = calculatePay(
      {
        basicSalary: 6000,
        components: [],
        tally: tally({ lateDays: 3, lateMinutes: 135 }),
      },
      rules({ latenessPolicy: LatenessPolicy.PRORATED }),
    );

    // 480-minute workday, 135 minutes late, $200 a day.
    expect(pay.latenessDeduction).toBe(56.25);
    expect(pay.netSalary).toBe(5943.75);
  });

  it('counts absences and late minutes from the attendance rows', () => {
    const counted = tallyAttendance(
      [
        { status: AttendanceStatus.ABSENT, checkIn: null },
        { status: AttendanceStatus.ABSENT, checkIn: null },
        { status: AttendanceStatus.LATE, checkIn: at(9, 45) },
        { status: AttendanceStatus.PRESENT, checkIn: at(9, 0) },
      ],
      rules(),
    );

    expect(counted).toEqual({ absentDays: 2, lateDays: 1, lateMinutes: 45 });
  });

  it('keeps the late grace in the late threshold', () => {
    const counted = tallyAttendance(
      [{ status: AttendanceStatus.LATE, checkIn: at(9, 20) }],
      rules({ lateAfterMinutes: 9 * 60 + 15 }),
    );

    expect(counted.lateMinutes).toBe(5);
  });

  it('never charges more than a day it was told to charge', () => {
    const pay = calculatePay(
      {
        basicSalary: 3000,
        components: [],
        tally: tally({ absentDays: 1 }),
      },
      rules({ absencePayDays: 0.25, payrollDaysPerMonth: 30 }),
    );

    expect(pay.absenceDeduction).toBe(25);
  });

  it('leaves out employees the month does not cover', () => {
    const period = { month: 11, year: 2026 };
    const active = {
      isDeleted: false,
      employmentStatus: EmploymentStatus.ACTIVE,
      joinDate: new Date('2026-01-01T00:00:00.000Z'),
    };

    expect(skipReasonFor(active, period)).toBeNull();
    expect(
      skipReasonFor(
        { ...active, joinDate: new Date('2026-12-01T00:00:00.000Z') },
        period,
      ),
    ).toBe('Joined after this month');
    expect(
      skipReasonFor(
        { ...active, employmentStatus: EmploymentStatus.INACTIVE },
        period,
      ),
    ).toBe('Not active');
    expect(skipReasonFor({ ...active, isDeleted: true }, period)).toBe(
      'Deactivated',
    );
  });

  it('knows the edges of a month', () => {
    expect(monthRange({ month: 2, year: 2026 })).toEqual({
      start: new Date('2026-02-01T00:00:00.000Z'),
      end: new Date('2026-03-01T00:00:00.000Z'),
    });
    expect(monthDays({ month: 2, year: 2026 }).end.toISOString()).toBe(
      '2026-02-28T00:00:00.000Z',
    );
    expect(monthDays({ month: 2, year: 2028 }).end.toISOString()).toBe(
      '2028-02-29T00:00:00.000Z',
    );
  });

  it('labels a period the way a payslip does', () => {
    expect(periodLabel({ month: 11, year: 2026 })).toBe('11/2026');
    expect(periodName({ month: 11, year: 2026 })).toBe('November 2026');
  });

  it('rounds money to the cent and writes it in the settings currency', () => {
    expect(roundMoney(56.255)).toBe(56.26);
    expect(formatMoney(5300, 'EGP')).toBe('EGP 5,300.00');
    expect(formatMoney(56.255, 'EGP')).toBe('EGP 56.26');
    expect(formatMoney(-25, 'USD')).toBe('-USD 25.00');
  });
});

describe('the payroll month basis', () => {
  const november = { month: 11, year: 2026 };

  it('counts a month as the fixed number of days the company set', () => {
    expect(payrollDaysFor(DEFAULT_COMPANY_SETTINGS, MONTH)).toBe(30);

    const rules = rulesFromSettings(
      { ...DEFAULT_COMPANY_SETTINGS, payrollDaysPerMonth: 26 },
      MONTH,
    );
    expect(rules.payrollDaysPerMonth).toBe(26);
  });

  it('counts the days the company works when that is the basis', () => {
    const settings = {
      ...DEFAULT_COMPANY_SETTINGS,
      payrollMonthBasis: PayrollMonthBasis.WORKING_DAYS,
    };

    // November 2026 has 30 days and four Fridays and Saturdays off.
    expect(payrollDaysFor(settings, MONTH)).toBe(22);

    const holiday = {
      dates: new Set(['2026-11-02']),
      yearly: new Set<string>(),
    };
    expect(
      payrollDaysFor(settings, { period: november, holidays: holiday }),
    ).toBe(21);
  });

  it('prices an absent day on the basis the company chose', () => {
    const salary = 6600;
    const tally = { absentDays: 1, lateDays: 0, lateMinutes: 0 };
    const pay = (basis: PayrollMonthBasis) =>
      calculatePay(
        { basicSalary: salary, components: [], tally },
        rulesFromSettings(
          {
            ...DEFAULT_COMPANY_SETTINGS,
            absencePayDays: 1,
            payrollMonthBasis: basis,
          },
          MONTH,
        ),
      );

    expect(pay(PayrollMonthBasis.FIXED_DAYS)).toMatchObject({
      dailyRate: 220,
      absenceDeduction: 220,
      netSalary: 6380,
    });
    expect(pay(PayrollMonthBasis.WORKING_DAYS)).toMatchObject({
      dailyRate: 300,
      absenceDeduction: 300,
      netSalary: 6300,
    });
  });
});

describe('a partial first month', () => {
  const november = { month: 11, year: 2026 };
  const joined = new Date('2026-11-15T00:00:00.000Z');

  it('pays the days from the join date on the fixed basis', () => {
    expect(paidDaysIn(november, joined, DEFAULT_COMPANY_SETTINGS, MONTH)).toBe(
      16,
    );
    expect(
      paidDaysIn(
        november,
        new Date('2026-10-20T00:00:00.000Z'),
        DEFAULT_COMPANY_SETTINGS,
        MONTH,
      ),
    ).toBe(30);
  });

  it('counts the working days from the join date on that basis', () => {
    const settings = {
      ...DEFAULT_COMPANY_SETTINGS,
      payrollMonthBasis: PayrollMonthBasis.WORKING_DAYS,
    };

    // 15 November 2026 is a Sunday: 16 days, four of them Fridays or Saturdays.
    expect(paidDaysIn(november, joined, settings, MONTH)).toBe(12);
  });

  it('pays the same share of the allowances as of the basic', () => {
    const pay = calculatePay(
      {
        basicSalary: 6000,
        components: [earning('Transport', 600)],
        tally: { absentDays: 0, lateDays: 0, lateMinutes: 0 },
        paidDays: 16,
      },
      rules(),
    );

    expect(pay).toMatchObject({
      paidBasicSalary: 3200,
      earnings: 320,
      allowances: 320,
      netSalary: 3520,
    });
    expect(pay.earningLines).toEqual([
      { label: 'Transport', detail: '', amount: 320 },
    ]);
  });

  it('pays the same day rate for the partial month as for an absence', () => {
    const pay = calculatePay(
      {
        basicSalary: 6000,
        components: [],
        tally: { absentDays: 0, lateDays: 0, lateMinutes: 0 },
        paidDays: 16,
      },
      rules(),
    );

    expect(pay).toMatchObject({
      basicSalary: 6000,
      paidBasicSalary: 3200,
      paidDays: 16,
      basisDays: 30,
      prorated: true,
      dailyRate: 200,
      netSalary: 3200,
    });
  });
});
