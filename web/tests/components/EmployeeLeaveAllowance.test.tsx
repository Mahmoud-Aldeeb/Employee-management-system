import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { Toaster } from 'react-hot-toast';
import { describe, expect, it } from 'vitest';
import EmployeeLeaveAllowance from '@/components/employees/EmployeeLeaveAllowance';
import { leaveAllowance } from '../msw/handlers';
import { server } from '../msw/server';
import { renderWithClient } from '../utils/render';

const renderAllowance = () =>
  renderWithClient(
    <>
      <EmployeeLeaveAllowance employeeId="emp-1" />
      <Toaster />
    </>,
  );

describe('EmployeeLeaveAllowance', () => {
  it('shows the computed balance and offers no clearing when nothing is set', async () => {
    server.use(leaveAllowance());

    renderAllowance();

    expect(await screen.findByText('Allowance for the year')).toBeInTheDocument();
    expect(screen.getAllByText('21').length).toBeGreaterThan(0);
    expect(
      screen.queryByRole('button', { name: 'Clear allowance' }),
    ).not.toBeInTheDocument();
  });

  it('sends the days and the reason an admin typed', async () => {
    const user = userEvent.setup();
    let sent: unknown = null;
    server.use(
      leaveAllowance(),
      http.put('/api/leave/allowances/:id', async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({});
      }),
    );
    renderAllowance();

    const days = await screen.findByLabelText('Days for the year');
    await user.type(days, '25');
    await user.type(screen.getByLabelText('Reason'), 'Long service');
    await user.click(screen.getByRole('button', { name: 'Set allowance' }));

    await waitFor(() => expect(sent).toEqual({ days: 25, reason: 'Long service' }));
    expect(await screen.findByText('Allowance set')).toBeInTheDocument();
  });

  it('wants a reason before it sends anything', async () => {
    const user = userEvent.setup();
    let called = false;
    server.use(
      leaveAllowance(),
      http.put('/api/leave/allowances/:id', () => {
        called = true;
        return HttpResponse.json({});
      }),
    );
    renderAllowance();

    await user.type(await screen.findByLabelText('Days for the year'), '25');
    await user.click(screen.getByRole('button', { name: 'Set allowance' }));

    expect(
      await screen.findByText('Give a reason for the change'),
    ).toBeInTheDocument();
    expect(called).toBe(false);
  });

  it('clears an allowance that is in force', async () => {
    const user = userEvent.setup();
    let cleared = false;
    server.use(
      leaveAllowance({
        entitlement: 30,
        remaining: 30,
        allowance: {
          days: 30,
          reason: 'Long service',
          setBy: 'owner@company.test',
          setAt: '2026-12-20T09:00:00.000Z',
        },
      }),
      http.delete('/api/leave/allowances/:id', () => {
        cleared = true;
        return HttpResponse.json({});
      }),
    );
    renderAllowance();

    expect(
      await screen.findByText(/An admin set this year's allowance/),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Clear allowance' }));

    await waitFor(() => expect(cleared).toBe(true));
    expect(await screen.findByText('Allowance cleared')).toBeInTheDocument();
  });
});
