import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import SalaryBreakdown from '@/components/salary/SalaryBreakdown';
import { formatMoney } from '@/lib/format';
import type { SalarySummary } from '@/types';
import { renderWithClient } from '../utils/render';

const salary = (overrides: Partial<SalarySummary> = {}): SalarySummary => ({
  basicSalary: 8000,
  components: [
    {
      name: 'Housing allowance',
      kind: 'EARNING',
      basis: 'FIXED',
      value: 1000,
      amount: 1000,
      detail: '',
    },
    {
      name: 'Social insurance',
      kind: 'DEDUCTION',
      basis: 'PERCENT_OF_BASIC',
      value: 11,
      amount: 880,
      detail: '11% of basic',
    },
  ],
  earnings: 1000,
  allowances: 1000,
  deductions: 880,
  netSalary: 8120,
  updatedAt: null,
  ...overrides,
});

describe('SalaryBreakdown', () => {
  it('names every line and the money it comes to', () => {
    renderWithClient(<SalaryBreakdown salary={salary()} />);

    expect(screen.getByText('Basic salary')).toBeInTheDocument();
    expect(screen.getByText('Housing allowance')).toBeInTheDocument();
    expect(screen.getByText('+ ' + formatMoney(1000))).toBeInTheDocument();
    expect(screen.getByText('Social insurance')).toBeInTheDocument();
    expect(screen.getByText('11% of basic')).toBeInTheDocument();
    expect(screen.getByText('- ' + formatMoney(880))).toBeInTheDocument();
    expect(screen.getByText('Net salary')).toBeInTheDocument();
    expect(screen.getByText(formatMoney(8120))).toBeInTheDocument();
  });

  it('shows the two figures of a salary written before the lines', () => {
    renderWithClient(
      <SalaryBreakdown
        salary={salary({ components: [], allowances: 500, deductions: 200 })}
      />,
    );

    expect(screen.getByText('Allowances')).toBeInTheDocument();
    expect(screen.getByText('Deductions')).toBeInTheDocument();
  });
});
