import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import SalaryComponentsEditor from '@/components/salary/SalaryComponentsEditor';
import { formatMoney } from '@/lib/format';
import type { SalaryComponent } from '@/types';
import { renderWithClient } from '../utils/render';

function Harness({ initial = [] }: { initial?: SalaryComponent[] }) {
  const [components, setComponents] = useState<SalaryComponent[]>(initial);

  return (
    <SalaryComponentsEditor
      basicSalary={8000}
      components={components}
      onChange={setComponents}
    />
  );
}

describe('SalaryComponentsEditor', () => {
  it('says the pay is the basic salary when there are no lines', () => {
    renderWithClient(<Harness />);

    expect(screen.getByText(/the pay is the basic salary alone/i)).toBeInTheDocument();
  });

  it('adds a line and works its amount out as the admin types', async () => {
    const user = userEvent.setup();
    renderWithClient(<Harness />);

    await user.click(screen.getByRole('button', { name: 'Add a line' }));
    await user.type(screen.getByLabelText('salary line 1 name'), 'Social insurance');
    await user.selectOptions(
      screen.getByLabelText('salary line 1 based on'),
      'PERCENT_OF_BASIC',
    );
    await user.clear(screen.getByLabelText('salary line 1 value'));
    await user.type(screen.getByLabelText('salary line 1 value'), '11');

    expect(screen.getByLabelText('salary line 1 amount')).toHaveTextContent(
      formatMoney(880),
    );
    expect(screen.getByText('Net')).toBeInTheDocument();
  });

  it('adds an allowance to the pay and shows the net', async () => {
    const user = userEvent.setup();
    renderWithClient(
      <Harness
        initial={[
          { name: 'Loan', kind: 'DEDUCTION', basis: 'FIXED', value: 500 },
        ]}
      />,
    );

    expect(screen.getByLabelText('salary line 1 amount')).toHaveTextContent(
      formatMoney(500),
    );

    await user.click(screen.getByRole('button', { name: 'Add a line' }));
    await user.type(screen.getByLabelText('salary line 2 name'), 'Housing allowance');
    await user.selectOptions(
      screen.getByLabelText('salary line 2 adds or takes'),
      'EARNING',
    );
    await user.clear(screen.getByLabelText('salary line 2 value'));
    await user.type(screen.getByLabelText('salary line 2 value'), '1000');

    expect(screen.getByText('Net').closest('div')).toHaveTextContent(
      formatMoney(8500),
    );
  });

  it('removes a line', async () => {
    const user = userEvent.setup();
    renderWithClient(
      <Harness
        initial={[
          { name: 'Loan', kind: 'DEDUCTION', basis: 'FIXED', value: 500 },
          { name: 'Tax', kind: 'DEDUCTION', basis: 'FIXED', value: 100 },
        ]}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Remove salary line 1' }));

    expect(screen.getByLabelText('salary line 1 name')).toHaveValue('Tax');
    expect(screen.queryByDisplayValue('Loan')).not.toBeInTheDocument();
  });

  it('keeps a line inside the box it sits in, even with a long name', () => {
    const longName =
      'Social insurance for the employee and every dependant in the household';
    const { container } = renderWithClient(
      <Harness
        initial={[
          { name: longName, kind: 'DEDUCTION', basis: 'FIXED', value: 200 },
          { name: 'Transport', kind: 'EARNING', basis: 'PERCENT_OF_BASIC', value: 10 },
        ]}
      />,
    );

    // Fixed column tracks are what used to make this table wider than the
    // dialog: the name field and the amount were pushed outside it. No line
    // may ask for a width the dialog cannot give.
    expect(container.querySelectorAll('[class*="grid-cols-["]')).toHaveLength(0);

    const name = screen.getByLabelText('salary line 1 name');
    // The name takes what is left of its row and may shrink, so it stays usable.
    expect(name.className).toContain('flex-1');
    expect(name.closest('div')?.className).toContain('flex');
    expect(name).toHaveValue(longName);

    // The delete button shares that row instead of sitting in a column of its own.
    expect(
      screen.getByRole('button', { name: 'Remove salary line 1' }).closest('div'),
    ).toBe(name.closest('div'));
  });
});
