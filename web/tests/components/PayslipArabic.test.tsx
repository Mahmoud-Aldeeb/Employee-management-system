import { screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it } from 'vitest';
import PrintPayslipView from '@/components/payslips/PrintPayslipView';
import { createDisplay } from '@/lib/i18n/display';
import { payrollPeriodName } from '@/lib/payroll';
import { navigationState } from '../mocks/navigation';
import { server } from '../msw/server';
import { renderWithClient } from '../utils/render';

const payslip = {
  _id: 'p1',
  employeeId: 'e1',
  month: 11,
  year: 2026,
  basicSalary: 5000,
  allowances: 500,
  deductions: 200,
  netSalary: 5300,
  earningLines: [] as { label: string; detail: string; amount: number }[],
  deductionLines: [] as { label: string; detail: string; amount: number }[],
  employee: {
    firstName: 'Sara',
    lastName: 'Ali',
    position: 'Accountant',
    department: 'Finance',
    email: 'sara@test.local',
  },
};

function renderPayslip(locale?: 'ar' | 'en') {
  navigationState.params = { id: 'p1' };
  server.use(http.get('/api/payslips/p1', () => HttpResponse.json(payslip)));
  return renderWithClient(<PrintPayslipView />, locale);
}

describe('the payslip in Arabic', () => {
  afterEach(() => {
    navigationState.params = {};
  });

  it('draws the printed payslip in Arabic with Latin digits', async () => {
    renderPayslip('ar');

    expect(await screen.findByText('اسم الموظف')).toBeVisible();
    expect(screen.getByText('المسمى الوظيفي')).toBeVisible();
    expect(screen.getByText('البريد الإلكتروني')).toBeVisible();
    expect(screen.getByText('الفترة')).toBeVisible();
    expect(screen.getAllByText('نوفمبر 2026').length).toBeGreaterThan(0);
    expect(screen.getByText('البيان')).toBeVisible();
    expect(screen.getByText('المبلغ')).toBeVisible();
    expect(screen.getByText('المرتب الأساسي')).toBeVisible();
    expect(screen.getByText('إجمالي الخصومات')).toBeVisible();
    expect(screen.getByText('المرتب الصافي')).toBeVisible();
    expect(screen.getByText('طباعة أو حفظ باسم PDF')).toBeVisible();

    const shown = document.body.textContent ?? '';
    expect(shown).not.toMatch(/[\u0660-\u0669\u06F0-\u06F9]/);
  });

  it('keeps the printed payslip exactly as it was in English', async () => {
    renderPayslip();

    expect(await screen.findByText('Employee Name')).toBeVisible();
    expect(screen.getByText('PAYSLIP')).toBeVisible();
    expect(screen.getByText('Description')).toBeVisible();
    expect(screen.getByText('Net Salary')).toBeVisible();
    expect(screen.getAllByText('November 2026').length).toBeGreaterThan(0);
    expect(screen.getByText('Print or save as PDF')).toBeVisible();
  });

  it('names the saved page after the employee and the period', async () => {
    renderPayslip('ar');

    await screen.findByText('اسم الموظف');
    expect(document.title).toBe('كشف مرتب Sara Ali نوفمبر 2026');
  });

  it('names the payroll period in the language on screen', () => {
    expect(payrollPeriodName(11, 2026, createDisplay('ar'))).toBe(
      'نوفمبر 2026',
    );
    expect(payrollPeriodName(11, 2026)).toBe('November 2026');
  });
});
