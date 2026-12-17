import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { Toaster } from 'react-hot-toast';
import { describe, expect, it, vi } from 'vitest';
import GeneratePayslipModal from '@/components/payslips/GeneratePayslipModal';
import { formatMoney } from '@/lib/format';
import type { DirectoryEntry } from '@/types';
import { server } from '../msw/server';
import { renderWithClient } from '../utils/render';

const sara: DirectoryEntry = {
  id: 'e1',
  firstName: 'Sara',
  lastName: 'Ali',
  position: 'Designer',
  department: 'Design',
  managerId: null,
  employmentStatus: 'ACTIVE',
  isDeleted: false,
  role: 'EMPLOYEE',
};

function renderModal() {
  const onClose = vi.fn();
  renderWithClient(
    <>
      <GeneratePayslipModal open onClose={onClose} employees={[sara]} />
      <Toaster />
    </>,
  );
  return onClose;
}

const SALARY_LINES = [
  {
    name: 'Housing allowance',
    kind: 'EARNING',
    basis: 'FIXED',
    value: 500,
    amount: 500,
    detail: '',
  },
  {
    name: 'Social insurance',
    kind: 'DEDUCTION',
    basis: 'PERCENT_OF_BASIC',
    value: 4,
    amount: 200,
    detail: '4% of basic',
  },
];

const serveSalary = () =>
  http.get('/api/employees/e1/salary', () =>
    HttpResponse.json({
      basicSalary: 5000,
      components: SALARY_LINES,
      earnings: 500,
      allowances: 500,
      deductions: 200,
      netSalary: 5300,
      updatedAt: null,
    }),
  );

describe('GeneratePayslipModal', () => {
  it('lists the employees from the directory', () => {
    renderModal();

    expect(screen.getByRole('option', { name: 'Sara Ali (Designer)' })).toBeInTheDocument();
  });

  it('fills the amounts from the current salary of the chosen employee', async () => {
    const user = userEvent.setup();
    server.use(serveSalary());
    renderModal();

    await user.selectOptions(screen.getByLabelText('Employee'), 'e1');

    await waitFor(() => expect(screen.getByLabelText('Basic Salary')).toHaveValue(5000));
    expect(screen.getByLabelText('payslip line 1 name')).toHaveValue('Housing allowance');
    expect(screen.getByLabelText('payslip line 1 amount')).toHaveTextContent(
      formatMoney(500),
    );
    expect(screen.getByLabelText('payslip line 2 name')).toHaveValue('Social insurance');
    expect(screen.getByLabelText('payslip line 2 based on')).toHaveValue('PERCENT_OF_BASIC');
    expect(screen.getByLabelText('payslip line 2 amount')).toHaveTextContent(
      formatMoney(200),
    );
    expect(screen.getByText('Net').closest('div')).toHaveTextContent(
      formatMoney(5300),
    );
  });

  it('sends the payslip with the amounts on screen', async () => {
    const user = userEvent.setup();
    let body: unknown;
    server.use(
      serveSalary(),
      http.post('/api/payslips', async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ success: true }, { status: 201 });
      }),
    );
    const onClose = renderModal();
    await user.selectOptions(screen.getByLabelText('Employee'), 'e1');
    await waitFor(() => expect(screen.getByLabelText('Basic Salary')).toHaveValue(5000));

    await user.click(screen.getByRole('button', { name: 'Generate' }));

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(body).toMatchObject({
      employeeId: 'e1',
      basicSalary: 5000,
      components: [
        { name: 'Housing allowance', kind: 'EARNING', basis: 'FIXED', value: 500 },
        {
          name: 'Social insurance',
          kind: 'DEDUCTION',
          basis: 'PERCENT_OF_BASIC',
          value: 4,
        },
      ],
    });
    expect(await screen.findByText('Payslip generated')).toBeInTheDocument();
  });

  it('lets the admin type the amounts when the salary cannot be loaded', async () => {
    const user = userEvent.setup();
    server.use(
      http.get('/api/employees/e1/salary', () =>
        HttpResponse.json({ error: 'Failed' }, { status: 500 }),
      ),
    );
    renderModal();

    await user.selectOptions(screen.getByLabelText('Employee'), 'e1');

    expect(
      await screen.findByText('Could not load the current salary. Enter the amounts manually.'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Basic Salary')).toHaveValue(0);
  });

  it('asks for an employee before generating', async () => {
    const user = userEvent.setup();
    renderModal();

    await user.click(screen.getByRole('button', { name: 'Generate' }));

    expect(await screen.findByText('Select an employee')).toBeInTheDocument();
  });
});
