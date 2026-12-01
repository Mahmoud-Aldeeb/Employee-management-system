import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import LeaveHistory from '@/components/leave/LeaveHistory';
import type { ApprovalStep, LeaveApplication } from '@/types';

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
});
