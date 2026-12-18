import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { Toaster } from 'react-hot-toast';
import { describe, expect, it, vi } from 'vitest';
import PayrollRunModal from '@/components/payslips/PayrollRunModal';
import type { PayrollLine, PayrollPreview } from '@/types';
import { server } from '../msw/server';
import { renderWithClient } from '../utils/render';

const saveBlob = vi.hoisted(() => vi.fn());
vi.mock('@/lib/download', () => ({ saveBlob }));

const line = (overrides: Partial<PayrollLine> = {}): PayrollLine => ({
  employeeId: 'e1',
  staffNumber: 'EMP-001',
  firstName: 'Sara',
  lastName: 'Ali',
  position: 'Accountant',
  department: 'Finance',
  status: 'ready',
  skipReason: null,
  payslipId: null,
  basicSalary: 6000,
  earnings: 600,
  allowances: 600,
  salaryDeductions: 300,
  absentDays: 2,
  lateDays: 3,
  lateMinutes: 135,
  absenceDeduction: 400,
  latenessDeduction: 300,
  deductions: 1000,
  netSalary: 5600,
  earningLines: [{ label: 'Allowances', detail: '', amount: 600 }],
  deductionLines: [
    { label: 'Deductions on record', detail: 'Recorded on the salary', amount: 300 },
    { label: 'Absence', detail: '2 days × 1 day pay at EGP 200.00 a day', amount: 400 },
    { label: 'Lateness', detail: '3 days late × 0.5 day pay', amount: 300 },
  ],
  ...overrides,
});

const preview = (overrides: Partial<PayrollPreview> = {}): PayrollPreview => ({
  month: 11,
  year: 2026,
  period: '11/2026',
  name: 'November 2026',
  companyName: 'Northwind Trading',
  rules: {
    absencePayDays: 1,
    latenessPolicy: 'PER_LATE_DAY',
    latenessPayDays: 0.5,
    payrollDaysPerMonth: 30,
    workdayMinutes: 480,
    lateAfterMinutes: 540,
  },
  lines: [
    line(),
    line({
      employeeId: 'e2',
      firstName: 'Omar',
      lastName: 'Hassan',
      status: 'issued',
      payslipId: 'p1',
      absentDays: 0,
      lateDays: 0,
      lateMinutes: 0,
      absenceDeduction: 0,
      latenessDeduction: 0,
      deductions: 0,
      netSalary: 3000,
      deductionLines: [],
    }),
    line({
      employeeId: 'e3',
      firstName: 'Nour',
      lastName: 'Sami',
      status: 'skipped',
      skipReason: 'Joined after this month',
      basicSalary: 0,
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
      deductionLines: [],
    }),
  ],
  totals: {
    employees: 3,
    ready: 1,
    issued: 1,
    skipped: 1,
    deductions: 1000,
    netSalary: 8600,
  },
  ...overrides,
});

function renderModal() {
  return renderWithClient(
    <>
      <PayrollRunModal open onClose={() => undefined} />
      <Toaster />
    </>,
  );
}

describe('PayrollRunModal', () => {
  it('shows every employee with the reason behind each deduction', async () => {
    server.use(http.get('/api/payroll/preview', () => HttpResponse.json(preview())));
    renderModal();

    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText('Sara Ali')).toBeInTheDocument();
    expect(within(dialog).getByText('Omar Hassan')).toBeInTheDocument();
    expect(
      within(dialog).getByText(/Absence: 2 days × 1 day pay at EGP 200.00 a day/),
    ).toBeInTheDocument();
    expect(within(dialog).getByText('Already issued')).toBeInTheDocument();
    expect(
      within(dialog).getByText('Skipped: Joined after this month'),
    ).toBeInTheDocument();
    expect(within(dialog).getByText('EGP 5,600.00')).toBeInTheDocument();
    expect(
      within(dialog).getByText(/Total \(1 to create, 1 already issued, 1 skipped\)/),
    ).toBeInTheDocument();
  });

  it('asks the server for the month that was chosen', async () => {
    const seen: URLSearchParams[] = [];
    server.use(
      http.get('/api/payroll/preview', ({ request }) => {
        seen.push(new URL(request.url).searchParams);
        return HttpResponse.json(preview());
      }),
    );
    renderModal();

    const dialog = await screen.findByRole('dialog');
    await waitFor(() => expect(seen).toHaveLength(1));
    expect(seen[0].get('month')).toBe(String(new Date().getMonth() || 12));

    const user = userEvent.setup();
    await user.selectOptions(within(dialog).getByLabelText('Payroll month'), '3');

    await waitFor(() => expect(seen.at(-1)?.get('month')).toBe('3'));
  });

  it('creates the payslips of the month and closes', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    let sent: unknown = null;
    server.use(
      http.get('/api/payroll/preview', () => HttpResponse.json(preview())),
      http.post('/api/payroll/run', async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({
          success: true,
          period: '11/2026',
          name: 'November 2026',
          created: 1,
          alreadyIssued: 1,
          skipped: 1,
        });
      }),
    );
    renderWithClient(
      <>
        <PayrollRunModal open onClose={onClose} />
        <Toaster />
      </>,
    );

    const dialog = await screen.findByRole('dialog');
    await user.click(
      await within(dialog).findByRole('button', { name: 'Create 1 payslip' }),
    );

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(sent).toMatchObject({ month: 11, year: 2026 });
    expect(
      await screen.findByText('Created 1 payslip(s) for November 2026'),
    ).toBeInTheDocument();
  });

  it('downloads the month as a spreadsheet', async () => {
    const user = userEvent.setup();
    server.use(
      http.get('/api/payroll/preview', () => HttpResponse.json(preview())),
      http.get('/api/payroll/export', () =>
        HttpResponse.json(new Blob(['sheet']), {
          headers: { 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
        }),
      ),
    );
    renderModal();

    const dialog = await screen.findByRole('dialog');
    await user.click(await within(dialog).findByRole('button', { name: /Download Excel/ }));

    await waitFor(() => expect(saveBlob).toHaveBeenCalledTimes(1));
    expect(saveBlob.mock.calls[0][1]).toBe('payroll-2026-11.xlsx');
  });

  it('cannot create anything when every payslip already exists', async () => {
    server.use(
      http.get('/api/payroll/preview', () =>
        HttpResponse.json(
          preview({
            lines: [line({ status: 'issued', payslipId: 'p1' })],
            totals: {
              employees: 1,
              ready: 0,
              issued: 1,
              skipped: 0,
              deductions: 1000,
              netSalary: 5600,
            },
          }),
        ),
      ),
    );
    renderModal();

    const dialog = await screen.findByRole('dialog');
    expect(
      await within(dialog).findByRole('button', { name: 'Create 0 payslips' }),
    ).toBeDisabled();
  });
});
