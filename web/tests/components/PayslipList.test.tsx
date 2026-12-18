import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import PayslipList from '@/components/payslips/PayslipList';
import type { Payslip } from '@/types';
import { server } from '../msw/server';
import { renderWithClient } from '../utils/render';

const saveBlob = vi.hoisted(() => vi.fn());
vi.mock('@/lib/download', () => ({ saveBlob }));

const payslip: Payslip = {
  _id: 'p1',
  staffNumber: 'EMP-007',
  employeeId: 'e1',
  month: 11,
  year: 2026,
  basicSalary: 6000,
  allowances: 600,
  deductions: 1000,
  netSalary: 5600,
  employee: { firstName: 'Sara', lastName: 'Ali' } as Payslip['employee'],
  createdAt: '2026-12-01T08:00:00.000Z',
};

describe('PayslipList', () => {
  it('shows the staff number the payslip was issued with', () => {
    renderWithClient(<PayslipList payslips={[payslip]} isAdmin />);

    expect(screen.getByRole('columnheader', { name: 'Staff number' })).toBeInTheDocument();
    expect(screen.getByText('EMP-007')).toBeInTheDocument();
  });

  it('shows a dash for a payslip with no number', () => {
    renderWithClient(
      <PayslipList payslips={[{ ...payslip, staffNumber: undefined }]} isAdmin />,
    );

    expect(screen.getByText('—')).toBeInTheDocument();
  });

  it('downloads the payslip as a PDF', async () => {
    const user = userEvent.setup();
    const seen: string[] = [];
    server.use(
      http.get('/api/payslips/p1/pdf', ({ request }) => {
        seen.push(request.url);
        return HttpResponse.json(new Blob(['%PDF-']), {
          headers: { 'Content-Type': 'application/pdf' },
        });
      }),
    );
    renderWithClient(<PayslipList payslips={[payslip]} isAdmin />);

    await user.click(
      screen.getByRole('button', {
        name: 'Download the PDF of the payslip for November 2026',
      }),
    );

    await waitFor(() => expect(saveBlob).toHaveBeenCalledTimes(1));
    expect(seen).toHaveLength(1);
    expect(saveBlob.mock.calls[0][1]).toBe('payslip-sara-ali-11-2026.pdf');
  });

  it('offers the print view instead of the PDF for an Arabic name', async () => {
    renderWithClient(
      <PayslipList
        payslips={[
          {
            ...payslip,
            employee: {
              ...(payslip.employee as Payslip['employee']),
              firstName: 'محمد',
              lastName: 'علي',
            } as Payslip['employee'],
          },
        ]}
        isAdmin
      />,
    );

    expect(
      screen.queryByRole('button', {
        name: 'Download the PDF of the payslip for November 2026',
      }),
    ).not.toBeInTheDocument();
    expect(screen.getByText('Print only')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Print/ })).toHaveAttribute(
      'href',
      '/en/print/payslips/p1',
    );
  });

  it('keeps the print view reachable', async () => {
    renderWithClient(<PayslipList payslips={[payslip]} isAdmin={false} />);

    expect(screen.getByRole('link', { name: /Print/ })).toHaveAttribute(
      'href',
      '/en/print/payslips/p1',
    );
  });
});
