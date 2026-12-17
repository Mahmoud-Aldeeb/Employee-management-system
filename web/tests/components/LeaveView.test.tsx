import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import LeaveView from '@/components/leave/LeaveView';
import type { ApprovalRequest } from '@/types';
import { admin, employee, signedIn } from '../msw/handlers';
import { server } from '../msw/server';
import { renderWithClient } from '../utils/render';

const balance = {
  year: 2026,
  tier: 'standard',
  entitlement: 21,
  taken: 3,
  pending: 1,
  remaining: 17,
  casual: { limit: 7, taken: 1, pending: 0, remaining: 6 },
  sickTaken: 0,
  annualAvailableFrom: '2023-08-01T00:00:00.000Z',
  annualAvailable: true,
};

const ownLeave = {
  _id: 'l1',
  id: 'l1',
  employeeId: 'e1',
  type: 'ANNUAL',
  startDate: '2026-12-01T00:00:00.000Z',
  endDate: '2026-12-03T00:00:00.000Z',
  reason: 'Family trip',
  status: 'PENDING',
  createdAt: '2026-11-20T10:00:00.000Z',
  days: 3,
  approvals: [
    {
      level: 1,
      approverName: 'Khaled Mansour',
      approverPosition: 'Product Engineering Lead',
      status: 'PENDING',
      decidedAt: null,
      note: null,
      auto: false,
    },
  ],
};

const incoming: ApprovalRequest = {
  id: 'r1',
  type: 'CASUAL',
  startDate: '2026-12-08T00:00:00.000Z',
  endDate: '2026-12-08T00:00:00.000Z',
  reason: 'University graduation ceremony',
  status: 'PENDING',
  createdAt: '2026-11-21T10:00:00.000Z',
  days: 1,
  approvals: [],
  employee: {
    id: 'e2',
    name: 'Reem Shawky',
    department: 'Marketing',
    position: 'Junior Content Designer',
  },
  waitingForMe: true,
};

function serveEmployee(requests: ApprovalRequest[] | (() => ApprovalRequest[])) {
  const read = typeof requests === 'function' ? requests : () => requests;

  server.use(
    signedIn(employee),
    http.get('/api/leave', () =>
      HttpResponse.json({ data: [ownLeave], employee: { isDeleted: false } }),
    ),
    http.get('/api/leave/balance', () => HttpResponse.json(balance)),
    http.get('/api/leave/approvals', () => HttpResponse.json({ data: read() })),
  );
}

describe('LeaveView for managers', () => {
  it('opens on the requests waiting for the manager', async () => {
    serveEmployee([incoming]);
    renderWithClient(<LeaveView />);

    const tab = await screen.findByRole('tab', { name: /Needs my approval/ });

    await waitFor(() => expect(tab).toHaveAttribute('aria-selected', 'true'));
    expect(await screen.findByText('Reem Shawky')).toBeInTheDocument();
    expect(within(tab).getByText('1')).toBeInTheDocument();
  });

  it('lets the manager switch to their own requests', async () => {
    const user = userEvent.setup();
    serveEmployee([incoming]);
    renderWithClient(<LeaveView />);

    await user.click(await screen.findByRole('tab', { name: 'My requests' }));

    expect(await screen.findByText('Waiting for Khaled Mansour')).toBeInTheDocument();
    expect(screen.queryByText('Reem Shawky')).not.toBeInTheDocument();
  });

  it('opens on their own requests when nothing is waiting for them', async () => {
    serveEmployee([{ ...incoming, waitingForMe: false, status: 'APPROVED' }]);
    renderWithClient(<LeaveView />);

    const tab = await screen.findByRole('tab', { name: 'My requests' });

    expect(tab).toHaveAttribute('aria-selected', 'true');
    expect(await screen.findByText('Waiting for Khaled Mansour')).toBeInTheDocument();
  });

  it('stays on the approvals tab after the last waiting request is decided', async () => {
    const user = userEvent.setup();
    let current = [incoming];
    serveEmployee(() => current);
    server.use(
      http.patch('/api/leave/r1', () => {
        current = [{ ...incoming, waitingForMe: false, status: 'APPROVED' }];
        return HttpResponse.json({ success: true });
      }),
    );
    renderWithClient(<LeaveView />);

    await user.click(await screen.findByRole('button', { name: 'Approve leave for Reem Shawky' }));

    await waitFor(() =>
      expect(screen.queryByRole('button', { name: /Approve leave/ })).not.toBeInTheDocument(),
    );
    expect(screen.getByRole('tab', { name: /Needs my approval/ })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.getByText('Reem Shawky')).toBeInTheDocument();
    expect(screen.getByText('APPROVED')).toBeInTheDocument();
  });

  it('opens the tracking of a request', async () => {
    const user = userEvent.setup();
    serveEmployee([]);
    renderWithClient(<LeaveView />);

    await user.click(await screen.findByRole('button', { name: 'Track' }));

    const dialog = await screen.findByRole('dialog', { name: 'Track request' });
    expect(within(dialog).getByText('Khaled Mansour')).toBeInTheDocument();
    expect(within(dialog).getByText('Waiting for a decision')).toBeInTheDocument();
  });
});

describe('LeaveView for employees without a team', () => {
  it('shows no approvals tab', async () => {
    serveEmployee([]);
    renderWithClient(<LeaveView />);

    expect(await screen.findByText('Waiting for Khaled Mansour')).toBeInTheDocument();
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Apply for Leave' })).toBeInTheDocument();
  });
});

describe('LeaveView for admins', () => {
  const adminLeave = {
    ...ownLeave,
    employee: {
      _id: 'e1',
      firstName: 'Sara',
      lastName: 'Ali',
      position: 'Designer',
    },
  };

  it('shows every request and lets an admin decide the pending ones', async () => {
    server.use(
      signedIn(admin),
      http.get('/api/leave', () =>
        HttpResponse.json({ success: true, data: [adminLeave] }),
      ),
    );
    renderWithClient(<LeaveView />);

    expect(await screen.findByText('Sara Ali')).toBeInTheDocument();
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Apply for Leave' })).not.toBeInTheDocument();
    expect(screen.getByText('Waiting for Khaled Mansour')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Approve leave for Sara Ali' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Reject leave for Sara Ali' }),
    ).toBeInTheDocument();
  });

  it('approves on the manager behalf and shows the new state', async () => {
    const user = userEvent.setup();
    let rows = [adminLeave];
    server.use(
      signedIn(admin),
      http.get('/api/leave', () => HttpResponse.json({ success: true, data: rows })),
      http.patch('/api/leave/l1', () => {
        rows = [{ ...adminLeave, status: 'APPROVED' }];
        return HttpResponse.json({ success: true });
      }),
    );
    renderWithClient(<LeaveView />);

    await user.click(
      await screen.findByRole('button', { name: 'Approve leave for Sara Ali' }),
    );

    await waitFor(() =>
      expect(
        screen.queryByRole('button', { name: 'Approve leave for Sara Ali' }),
      ).not.toBeInTheDocument(),
    );
    expect(screen.getByText('APPROVED')).toBeInTheDocument();
  });

  it('asks for a reason before an admin rejects a request', async () => {
    const user = userEvent.setup();
    server.use(
      signedIn(admin),
      http.get('/api/leave', () =>
        HttpResponse.json({ success: true, data: [adminLeave] }),
      ),
    );
    renderWithClient(<LeaveView />);

    await user.click(
      await screen.findByRole('button', { name: 'Reject leave for Sara Ali' }),
    );

    const dialog = await screen.findByRole('dialog', { name: 'Reject request' });
    await user.click(within(dialog).getByRole('button', { name: 'Reject request' }));
    expect(await within(dialog).findByText('Please give a reason')).toBeInTheDocument();
  });

  it('asks the API only for requests that have waited long enough', async () => {
    const user = userEvent.setup();
    const seen: URLSearchParams[] = [];
    server.use(
      signedIn(admin),
      http.get('/api/leave', ({ request }) => {
        seen.push(new URL(request.url).searchParams);
        return HttpResponse.json({ success: true, data: [adminLeave] });
      }),
    );
    renderWithClient(<LeaveView />);

    await user.selectOptions(
      await screen.findByLabelText('Filter by how long a request has waited'),
      '7',
    );

    await waitFor(() => expect(seen.at(-1)?.get('waitingDays')).toBe('7'));
  });
});
