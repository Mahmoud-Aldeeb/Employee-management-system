import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import LeaveHistory from '@/components/leave/LeaveHistory';
import type { ApprovalStep, LeaveApplication } from '@/types';
import { renderWithLocale as render } from '../utils/render';

const step = (overrides: Partial<ApprovalStep> = {}): ApprovalStep => ({
  level: 1,
  approverName: 'Mona Hassan',
  approverPosition: 'Lead',
  status: 'PENDING',
  decidedAt: null,
  note: null,
  auto: false,
  ...overrides,
});

const leave: LeaveApplication = {
  _id: 'l1',
  employeeId: 'e1',
  type: 'ANNUAL',
  startDate: '2026-12-01T00:00:00.000Z',
  endDate: '2026-12-03T00:00:00.000Z',
  reason: 'Family trip',
  status: 'PENDING',
  createdAt: '2026-11-20T10:00:00.000Z',
  days: 3,
  approvals: [
    step({ status: 'APPROVED' }),
    step({ level: 2, approverName: 'Dalia Nasser' }),
  ],
  employee: {
    _id: 'e1',
    firstName: 'Sara',
    lastName: 'Ali',
    email: 'sara@test.local',
    phone: '0100',
    position: 'Designer',
    basicSalary: 0,
    allowances: 0,
    deductions: 0,
    employmentStatus: 'ACTIVE',
    joinDate: '2025-01-01T00:00:00.000Z',
    isDeleted: false,
    bio: '',
  },
};

describe('LeaveHistory', () => {
  it('shows who a pending request is waiting for', () => {
    render(<LeaveHistory leaves={[leave]} isAdmin={false} onTrack={vi.fn()} />);

    expect(screen.getByText('PENDING')).toBeInTheDocument();
    expect(screen.getByText('Waiting for Dalia Nasser')).toBeInTheDocument();
  });

  it('shows who rejected a request', () => {
    render(
      <LeaveHistory
        leaves={[
          {
            ...leave,
            status: 'REJECTED',
            approvals: [step({ status: 'REJECTED', note: 'Busy period' })],
          },
        ]}
        isAdmin={false}
        onTrack={vi.fn()}
      />,
    );

    expect(screen.getByText('Rejected by Mona Hassan')).toBeInTheDocument();
  });

  it('gives an admin a decision on a pending request', async () => {
    const user = userEvent.setup();
    const onDecide = vi.fn();
    render(
      <LeaveHistory
        leaves={[leave]}
        isAdmin
        onTrack={vi.fn()}
        onDecide={onDecide}
      />,
    );

    await user.click(
      screen.getByRole('button', { name: 'Approve leave for Sara Ali' }),
    );
    expect(onDecide).toHaveBeenCalledWith(leave, 'APPROVED');

    await user.click(
      screen.getByRole('button', { name: 'Reject leave for Sara Ali' }),
    );
    expect(onDecide).toHaveBeenCalledWith(leave, 'REJECTED');
  });

  it('opens the tracking of the chosen request', async () => {
    const user = userEvent.setup();
    const onTrack = vi.fn();
    render(<LeaveHistory leaves={[leave]} isAdmin={false} onTrack={onTrack} />);

    await user.click(screen.getByRole('button', { name: 'Track' }));

    expect(onTrack).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'l1', status: 'PENDING', reason: 'Family trip' }),
    );
  });

  it('shows the employee to admins and gives them no decision buttons', () => {
    render(<LeaveHistory leaves={[leave]} isAdmin onTrack={vi.fn()} />);

    expect(screen.getByText('Sara Ali')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Approve|Reject/ })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Track' })).toBeInTheDocument();
  });

  it('says when there is nothing to show', () => {
    render(<LeaveHistory leaves={[]} isAdmin={false} onTrack={vi.fn()} />);

    expect(screen.getByText('No records found')).toBeInTheDocument();
  });

  it('offers a withdrawal while the request is still waiting', async () => {
    const user = userEvent.setup();
    const onCancel = vi.fn();
    render(
      <LeaveHistory
        leaves={[{ ...leave, canWithdraw: true }]}
        isAdmin={false}
        onTrack={vi.fn()}
        onCancel={onCancel}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Withdraw' }));

    expect(onCancel).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'l1', mode: 'withdraw', days: 3 }),
    );
  });

  it('offers to cancel a leave that is already approved', async () => {
    const user = userEvent.setup();
    const onCancel = vi.fn();
    render(
      <LeaveHistory
        leaves={[
          { ...leave, status: 'APPROVED', canRequestCancellation: true },
        ]}
        isAdmin={false}
        onTrack={vi.fn()}
        onCancel={onCancel}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Cancel leave' }));

    expect(onCancel).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'l1', mode: 'cancellation' }),
    );
  });

  it('says when a cancellation is waiting and who it waits for', () => {
    render(
      <LeaveHistory
        leaves={[
          {
            ...leave,
            status: 'APPROVED',
            cancellation: {
              status: 'PENDING',
              requestedAt: '2026-11-25T10:00:00.000Z',
              reason: 'Trip cancelled',
              withdrawn: false,
              approvals: [step({ approverName: 'Mona Hassan' })],
              decidedAt: null,
            },
          },
        ]}
        isAdmin={false}
        onTrack={vi.fn()}
      />,
    );

    expect(
      screen.getByText('Cancellation waiting for Mona Hassan'),
    ).toBeInTheDocument();
  });

  it('marks a cancelled request and says the days came back', () => {
    render(
      <LeaveHistory
        leaves={[
          {
            ...leave,
            status: 'CANCELLED',
            cancellation: {
              status: 'APPROVED',
              requestedAt: '2026-11-25T10:00:00.000Z',
              reason: 'Trip cancelled',
              withdrawn: false,
              approvals: [],
              decidedAt: '2026-11-26T10:00:00.000Z',
            },
          },
        ]}
        isAdmin={false}
        onTrack={vi.fn()}
      />,
    );

    expect(screen.getByText('CANCELLED')).toBeInTheDocument();
    expect(
      screen.getByText('Cancelled: the days are back in the balance'),
    ).toBeInTheDocument();
  });

  it('lets an admin decide a cancellation that is waiting', async () => {
    const user = userEvent.setup();
    const onDecideCancellation = vi.fn();
    render(
      <LeaveHistory
        leaves={[
          { ...leave, status: 'APPROVED', canDecideCancellation: true },
        ]}
        isAdmin
        onTrack={vi.fn()}
        onDecideCancellation={onDecideCancellation}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Approve cancellation' }));
    await user.click(screen.getByRole('button', { name: 'Reject cancellation' }));

    expect(onDecideCancellation).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ _id: 'l1' }),
      'APPROVED',
    );
    expect(onDecideCancellation).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ _id: 'l1' }),
      'REJECTED',
    );
  });
});
