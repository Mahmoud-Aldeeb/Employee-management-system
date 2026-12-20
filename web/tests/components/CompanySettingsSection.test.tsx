import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { Toaster } from 'react-hot-toast';
import { describe, expect, it } from 'vitest';
import CompanySettingsSection from '@/components/settings/CompanySettingsSection';
import { companySettings } from '../msw/handlers';
import { server } from '../msw/server';
import { renderWithClient } from '../utils/render';

function renderSection() {
  return renderWithClient(
    <>
      <CompanySettingsSection />
      <Toaster />
    </>,
  );
}

describe('CompanySettingsSection', () => {
  it('shows the saved settings', async () => {
    server.use(
      companySettings({
        companyName: 'Northwind Trading',
        weekendDays: [0, 6],
        departments: ['Engineering', 'Design'],
      }),
    );
    renderSection();

    expect(await screen.findByLabelText('Company name')).toHaveValue(
      'Northwind Trading',
    );
    expect(screen.getByLabelText('Currency')).toHaveValue('EGP');
    expect(screen.getByLabelText('Workday starts')).toHaveValue('09:00');
    expect(screen.getByLabelText('Late grace (minutes)')).toHaveValue(0);
    expect(screen.getByRole('checkbox', { name: 'Sunday' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Monday' })).not.toBeChecked();
    expect(screen.getByLabelText('Department 1')).toHaveValue('Engineering');
    expect(screen.getByLabelText('Department 2')).toHaveValue('Design');
  });

  it('saves the edited settings', async () => {
    const user = userEvent.setup();
    let sent: unknown = null;
    server.use(
      companySettings(),
      http.put('/api/company-settings', async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({ success: true, data: sent });
      }),
    );
    renderSection();

    const name = await screen.findByLabelText('Company name');
    await user.clear(name);
    await user.type(name, 'Northwind Trading');
    await user.click(screen.getByRole('checkbox', { name: 'Sunday' }));
    await user.click(screen.getByRole('button', { name: 'Add department' }));
    await user.type(screen.getByLabelText('Department 11'), 'Legal');
    await user.click(screen.getByRole('button', { name: 'Save settings' }));

    await waitFor(() =>
      expect(sent).toMatchObject({
        companyName: 'Northwind Trading',
        currency: 'EGP',
        weekendDays: [0, 5, 6],
      }),
    );
    expect((sent as { departments: string[] }).departments).toContain('Legal');
    expect(await screen.findByText('Company settings saved')).toBeInTheDocument();
  });

  it('saves the leave rules', async () => {
    const user = userEvent.setup();
    let sent: unknown = null;
    server.use(
      companySettings(),
      http.put('/api/company-settings', async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({ success: true, data: sent });
      }),
    );
    renderSection();

    const casual = await screen.findByLabelText('Casual leave a year (days)');
    await user.clear(casual);
    await user.type(casual, '10');
    await user.click(screen.getByRole('button', { name: 'Save settings' }));

    await waitFor(() =>
      expect(sent).toMatchObject({
        leaveAnnualFirstYear: 15,
        leaveAnnualStandard: 21,
        leaveAnnualSenior: 30,
        leaveSeniorAfterYears: 10,
        leaveAnnualWaitingMonths: 6,
        leaveCasualPerYear: 10,
        leaveCasualMaxPerRequest: 2,
        leaveCarryOverEnabled: false,
        leaveCarryOverMaxDays: 5,
      }),
    );
  });

  it('refuses leave numbers that make no sense', async () => {
    const user = userEvent.setup();
    server.use(companySettings());
    renderSection();

    const first = await screen.findByLabelText('First-year annual leave (days)');
    await user.clear(first);
    await user.type(first, '25');
    await user.click(screen.getByRole('button', { name: 'Save settings' }));

    expect(
      await screen.findByRole('alert'),
    ).toHaveTextContent('The annual leave cannot shrink as service grows');
  });

  it('saves the payroll rules', async () => {
    const user = userEvent.setup();
    let sent: unknown = null;
    server.use(
      companySettings(),
      http.put('/api/company-settings', async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({ success: true, data: sent });
      }),
    );
    renderSection();

    const absence = await screen.findByLabelText('Days of pay an absence costs');
    await user.clear(absence);
    await user.type(absence, '1');

    const days = screen.getByLabelText('Payroll days a month');
    await user.clear(days);
    await user.type(days, '26');

    await user.selectOptions(
      screen.getByLabelText('Lateness'),
      'PER_LATE_DAY',
    );
    const lateDays = await screen.findByLabelText('Days of pay a late day costs');
    await user.clear(lateDays);
    await user.type(lateDays, '0.5');

    await user.click(screen.getByRole('button', { name: 'Save settings' }));

    await waitFor(() =>
      expect(sent).toMatchObject({
        absencePayDays: 1,
        latenessPolicy: 'PER_LATE_DAY',
        latenessPayDays: 0.5,
        payrollDaysPerMonth: 26,
      }),
    );
  });

  it('saves a month counted by the days the company works', async () => {
    const user = userEvent.setup();
    let sent: unknown = null;
    server.use(
      companySettings(),
      http.put('/api/company-settings', async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({ success: true, data: sent });
      }),
    );
    renderSection();

    await user.selectOptions(
      await screen.findByLabelText('How a payroll month is counted'),
      'WORKING_DAYS',
    );
    expect(
      screen.queryByLabelText('Payroll days a month'),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Save settings' }));

    await waitFor(() =>
      expect(sent).toMatchObject({
        payrollMonthBasis: 'WORKING_DAYS',
        payrollDaysPerMonth: 30,
      }),
    );
  });

  it('removes a department', async () => {
    const user = userEvent.setup();
    server.use(companySettings({ departments: ['Engineering', 'Design'] }));
    renderSection();

    await screen.findByLabelText('Department 2');
    await user.click(screen.getByRole('button', { name: 'Remove department 2' }));

    expect(screen.queryByLabelText('Department 2')).not.toBeInTheDocument();
  });

  it('refuses a workday that ends before it starts', async () => {
    const user = userEvent.setup();
    server.use(companySettings());
    renderSection();

    const start = await screen.findByLabelText('Workday starts');
    fireEvent.change(start, { target: { value: '18:00' } });
    await user.click(screen.getByRole('button', { name: 'Save settings' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The workday must start before it ends',
    );
  });

  it('refuses a week with no working day', async () => {
    const user = userEvent.setup();
    server.use(companySettings({ weekendDays: [0, 1, 2, 3, 4, 5] }));
    renderSection();

    await screen.findByLabelText('Company name');
    await user.click(screen.getByRole('checkbox', { name: 'Saturday' }));
    await user.click(screen.getByRole('button', { name: 'Save settings' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Keep at least one working day in the week',
    );
  });
});
