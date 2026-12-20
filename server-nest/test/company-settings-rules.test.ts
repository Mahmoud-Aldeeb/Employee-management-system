import { describe, expect, it } from 'vitest';
import { DEFAULT_COMPANY_SETTINGS } from '../src/company-settings/company-settings.defaults.js';
import {
  findDepartment,
  isWeekendDay,
  lateAfterMinutes,
  normalizeSettings,
  settingsChanges,
  settingsProblem,
  timeToMinutes,
} from '../src/company-settings/company-settings.rules.js';

const draft = (overrides: Partial<typeof DEFAULT_COMPANY_SETTINGS> = {}) => ({
  ...DEFAULT_COMPANY_SETTINGS,
  ...overrides,
});

describe('company settings rules', () => {
  it('ships the values the app was hardcoded to', () => {
    expect(DEFAULT_COMPANY_SETTINGS).toMatchObject({
      workdayStart: '09:00',
      workdayEnd: '17:00',
      lateGraceMinutes: 0,
      weekendDays: [5, 6],
    });
    expect(DEFAULT_COMPANY_SETTINGS.departments).toContain('Engineering');
  });

  it('ships the Egyptian leave rules, with nothing carried over', () => {
    expect(DEFAULT_COMPANY_SETTINGS).toMatchObject({
      leaveAnnualFirstYear: 15,
      leaveAnnualStandard: 21,
      leaveAnnualSenior: 30,
      leaveSeniorAfterYears: 10,
      leaveAnnualWaitingMonths: 6,
      leaveCasualPerYear: 7,
      leaveCasualMaxPerRequest: 2,
      leaveCarryOverEnabled: false,
      leaveCarryOverMaxDays: 5,
    });
  });

  it('accepts a company with its own leave rules', () => {
    expect(
      settingsProblem(
        draft({
          leaveAnnualFirstYear: 20,
          leaveAnnualStandard: 25,
          leaveAnnualSenior: 35,
          leaveSeniorAfterYears: 5,
          leaveAnnualWaitingMonths: 3,
          leaveCasualPerYear: 10,
          leaveCasualMaxPerRequest: 3,
        }),
      ),
    ).toBeNull();
  });

  it('refuses leave numbers that make no sense', () => {
    expect(settingsProblem(draft({ leaveAnnualFirstYear: 25 }))).toBe(
      'The annual leave cannot shrink as service grows',
    );
    expect(settingsProblem(draft({ leaveAnnualStandard: 5 }))).toBe(
      'The annual leave cannot shrink as service grows',
    );
    expect(settingsProblem(draft({ leaveCasualPerYear: 1 }))).toBe(
      "One casual request cannot be longer than the whole year's allowance",
    );
    expect(settingsProblem(draft({ leaveSeniorAfterYears: 0 }))).toContain(
      'whole number of years',
    );
    expect(settingsProblem(draft({ leaveAnnualWaitingMonths: 30 }))).toContain(
      'whole number of months',
    );
    expect(settingsProblem(draft({ leaveCasualPerYear: 2.5 }))).toContain(
      'whole number of days',
    );
  });

  it('reports a changed leave rule in the audit log', () => {
    const changes = settingsChanges(
      draft(),
      draft({ leaveCasualPerYear: 10, leaveAnnualWaitingMonths: 3 }),
    );

    expect(changes.map((change) => change.field)).toEqual([
      'leaveAnnualWaitingMonths',
      'leaveCasualPerYear',
    ]);
    expect(changes[1]).toEqual({
      field: 'leaveCasualPerYear',
      from: 7,
      to: 10,
    });
  });

  it('puts the late threshold at the workday start plus the grace', () => {
    expect(lateAfterMinutes(draft())).toBe(9 * 60);
    expect(
      lateAfterMinutes(draft({ workdayStart: '08:15', lateGraceMinutes: 20 })),
    ).toBe(8 * 60 + 35);
    expect(timeToMinutes('23:59')).toBe(23 * 60 + 59);
  });

  it('reads the weekend days from the settings', () => {
    expect(isWeekendDay(draft({ weekendDays: [0] }), 0)).toBe(true);
    expect(isWeekendDay(draft({ weekendDays: [0] }), 5)).toBe(false);
  });

  it('accepts a sensible draft', () => {
    expect(settingsProblem(draft())).toBeNull();
    expect(
      settingsProblem(
        draft({
          companyName: '  Northwind   Trading ',
          workdayStart: '08:30',
          workdayEnd: '16:30',
          lateGraceMinutes: 10,
          weekendDays: [0, 6],
          departments: ['Engineering', 'Design'],
        }),
      ),
    ).toBeNull();
  });

  it('keeps the currency a three-letter code, in capitals', () => {
    expect(normalizeSettings(draft({ currency: ' usd ' })).currency).toBe('USD');
    expect(settingsProblem(draft({ currency: 'egp' }))).toBeNull();
    expect(settingsProblem(draft({ currency: 'Euros' }))).toContain(
      'three-letter code',
    );
  });

  it('refuses a workday that ends before it starts', () => {
    expect(
      settingsProblem(draft({ workdayStart: '17:00', workdayEnd: '09:00' })),
    ).toBe('The workday must start before it ends');
    expect(
      settingsProblem(draft({ workdayStart: '09:00', workdayEnd: '09:00' })),
    ).toBe('The workday must start before it ends');
    expect(settingsProblem(draft({ workdayStart: '9:00' }))).toBe(
      'The workday must start at a time like 09:00',
    );
  });

  it('keeps at least one working day in the week', () => {
    expect(settingsProblem(draft({ weekendDays: [0, 1, 2, 3, 4, 5, 6] }))).toBe(
      'Keep at least one working day in the week',
    );
    expect(settingsProblem(draft({ weekendDays: [] }))).toContain(
      'at least one weekend day',
    );
    expect(settingsProblem(draft({ weekendDays: [5, 5] }))).toBe(
      'Each weekend day can only be chosen once',
    );
    expect(settingsProblem(draft({ weekendDays: [7] }))).toBe(
      'Weekend days must be days of the week',
    );
  });

  it('refuses duplicate, empty and missing departments', () => {
    expect(settingsProblem(draft({ departments: [] }))).toBe(
      'Add at least one department',
    );
    expect(settingsProblem(draft({ departments: ['Design', '  '] }))).toBe(
      'A department name cannot be empty',
    );
    expect(
      settingsProblem(draft({ departments: ['Design', ' design '] })),
    ).toBe('The department "design" is listed twice');
    expect(
      settingsProblem(draft({ departments: ['x'.repeat(61)] })),
    ).toContain('cannot be longer than 60');
  });

  it('refuses an empty company name and a silly grace', () => {
    expect(settingsProblem(draft({ companyName: '   ' }))).toBe(
      'Enter the company name',
    );
    expect(settingsProblem(draft({ lateGraceMinutes: -1 }))).toContain(
      'whole number of minutes',
    );
    expect(settingsProblem(draft({ lateGraceMinutes: 3.5 }))).toContain(
      'whole number of minutes',
    );
  });

  it('tidies the draft before it is stored', () => {
    expect(
      normalizeSettings(
        draft({
          companyName: '  Northwind   Trading ',
          departments: ['  Design  ', 'Engineering'],
          weekendDays: [6, 5],
        }),
      ),
    ).toMatchObject({
      companyName: 'Northwind Trading',
      departments: ['Design', 'Engineering'],
      weekendDays: [5, 6],
    });
  });

  it('reports only the fields that changed', () => {
    const before = draft();
    const changes = settingsChanges(
      before,
      draft({ workdayStart: '10:00', weekendDays: [0] }),
    );

    expect(changes.map((change) => change.field)).toEqual([
      'workdayStart',
      'weekendDays',
    ]);
    expect(settingsChanges(before, draft())).toEqual([]);
  });

  it('matches a department regardless of case and spacing', () => {
    expect(findDepartment(['Human Resources', 'Design'], ' human resources ')).toBe(
      'Human Resources',
    );
    expect(findDepartment(['Design'], 'Marketing')).toBeNull();
  });
});
