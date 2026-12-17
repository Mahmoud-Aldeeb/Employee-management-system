import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';
import PrintPayslipView from '@/components/payslips/PrintPayslipView';
import { navigationState } from '../mocks/navigation';
import { server } from '../msw/server';
import { renderWithClient } from '../utils/render';

const payslip = (firstName: string, lastName: string) => ({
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
    firstName,
    lastName,
    position: 'Accountant',
    department: 'Finance',
    email: 'sara@test.local',
  },
});

function renderPayslip(data: ReturnType<typeof payslip>) {
  navigationState.params = { id: 'p1' };
  server.use(http.get('/api/payslips/p1', () => HttpResponse.json(data)));
  return renderWithClient(<PrintPayslipView />);
}

describe('PrintPayslipView', () => {
  afterEach(() => {
    navigationState.params = {};
  });

  it('offers the browser print and the downloaded PDF for a Latin name', async () => {
    renderPayslip(payslip('Sara', 'Ali'));

    expect(await screen.findByText('Sara Ali')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Print or save as PDF/ }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Download PDF/ })).toBeInTheDocument();
    expect(screen.queryByText(/Arabic letters/)).not.toBeInTheDocument();
  });

  it('prints an Arabic name and hides the PDF the writer cannot draw', async () => {
    renderPayslip(payslip('محمد', 'علي'));

    expect(await screen.findByText('محمد علي')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Print or save as PDF/ }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Download PDF/ }),
    ).not.toBeInTheDocument();
    expect(screen.getByText(/Arabic letters/)).toBeInTheDocument();
  });

  it('gives every named line its own row', async () => {
    renderPayslip({
      ...payslip('Sara', 'Ali'),
      earningLines: [{ label: 'Housing allowance', detail: '', amount: 500 }],
      deductionLines: [
        { label: 'Social insurance', detail: '4% of basic', amount: 200 },
      ],
    });

    expect(await screen.findByText('Housing allowance')).toBeInTheDocument();
    expect(screen.getByText('Social insurance')).toBeInTheDocument();
    expect(screen.getByText('4% of basic')).toBeInTheDocument();
    expect(screen.queryByText('Allowances')).not.toBeInTheDocument();
  });

  it('prints the page from the browser', async () => {
    const user = userEvent.setup();
    const print = vi.fn();
    Object.defineProperty(window, 'print', { value: print, writable: true });
    renderPayslip(payslip('Sara', 'Ali'));

    await user.click(
      await screen.findByRole('button', { name: /Print or save as PDF/ }),
    );

    expect(print).toHaveBeenCalled();
  });

  it('names the saved file after the employee and the period', async () => {
    renderPayslip(payslip('Sara', 'Ali'));

    await screen.findByText('Sara Ali');
    expect(document.title).toBe('Payslip Sara Ali 11-2026');
  });
});
