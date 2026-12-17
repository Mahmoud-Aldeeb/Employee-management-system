import { describe, expect, it } from 'vitest';
import {
  cancellationDetail,
  describeRoute,
  joinNames,
  requestToTrackable,
  statusDetail,
  stepStates,
  toTrackable,
} from '@/lib/approvals';
import type { ApprovalRequest, ApprovalStep, LeaveApplication } from '@/types';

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

const chain = (first: ApprovalStep['status'], second: ApprovalStep['status']) => [
  step({ level: 1, approverName: 'Mona Hassan', status: first }),
  step({ level: 2, approverName: 'Dalia Nasser', status: second }),
];

describe('stepStates', () => {
  it('marks the first undecided step as waiting and the next ones as upcoming', () => {
    expect(stepStates(chain('APPROVED', 'PENDING'), 'PENDING')).toEqual(['approved', 'waiting']);
    expect(stepStates(chain('PENDING', 'PENDING'), 'PENDING')).toEqual(['waiting', 'upcoming']);
  });

  it('shows the steps after a rejection as not needed', () => {
    expect(stepStates(chain('REJECTED', 'PENDING'), 'REJECTED')).toEqual(['rejected', 'skipped']);
  });

  it('shows every step as approved once the request is approved', () => {
    expect(stepStates(chain('APPROVED', 'APPROVED'), 'APPROVED')).toEqual(['approved', 'approved']);
  });
});

describe('statusDetail', () => {
  it('names who a pending request is waiting for', () => {
    expect(statusDetail({ status: 'PENDING', approvals: chain('APPROVED', 'PENDING') })).toBe(
      'Waiting for Dalia Nasser',
    );
  });

  it('names who rejected a request', () => {
    expect(statusDetail({ status: 'REJECTED', approvals: chain('REJECTED', 'PENDING') })).toBe(
      'Rejected by Mona Hassan',
    );
  });

  it('says when no manager was needed', () => {
    expect(
      statusDetail({
        status: 'APPROVED',
        approvals: [step({ status: 'APPROVED', auto: true, approverName: 'Automatic' })],
      }),
    ).toBe('Approved automatically');
  });

  it('says nothing for an approved request or one without steps', () => {
    expect(statusDetail({ status: 'APPROVED', approvals: chain('APPROVED', 'APPROVED') })).toBeNull();
    expect(statusDetail({ status: 'PENDING' })).toBeNull();
  });
});

describe('trackable adapters', () => {
  it('turns a leave into something the timeline can show', () => {
    const leave: LeaveApplication = {
      _id: 'l1',
      employeeId: 'e1',
      type: 'ANNUAL',
      startDate: '2026-12-01T00:00:00.000Z',
      endDate: '2026-12-02T00:00:00.000Z',
      reason: 'Trip',
      status: 'PENDING',
      createdAt: '2026-11-20T10:00:00.000Z',
      days: 2,
    };

    expect(toTrackable(leave)).toMatchObject({ id: 'l1', days: 2, approvals: [] });
    expect(
      toTrackable({ ...leave, id: 'x1', approvals: chain('PENDING', 'PENDING') }).approvals,
    ).toHaveLength(2);
  });

  it('turns an approval request into something the timeline can show', () => {
    const request: ApprovalRequest = {
      id: 'r1',
      type: 'CASUAL',
      startDate: '2026-12-01T00:00:00.000Z',
      endDate: '2026-12-01T00:00:00.000Z',
      reason: 'Errand',
      status: 'PENDING',
      createdAt: '2026-11-20T10:00:00.000Z',
      days: 1,
      approvals: chain('PENDING', 'PENDING'),
      employee: { id: 'e1', name: 'Reem Shawky', department: 'Marketing', position: 'Designer' },
      waitingForMe: true,
    };

    expect(requestToTrackable(request)).toMatchObject({ id: 'r1', employeeName: 'Reem Shawky' });
  });
});

describe('describeRoute', () => {
  it('lists the managers in order', () => {
    expect(
      describeRoute({
        data: [
          { name: 'Mona Hassan', position: 'Lead' },
          { name: 'Dalia Nasser', position: 'Head' },
        ],
        needsAdmin: false,
      }),
    ).toBe('Your request will be reviewed by Mona Hassan, then Dalia Nasser.');
    expect(joinNames(['A'])).toBe('A');
  });

  it('explains an admin review and an unavailable manager', () => {
    expect(describeRoute({ data: [], needsAdmin: true })).toBe(
      'You have no manager, so an administrator will review your request.',
    );
    expect(describeRoute({ data: [], needsAdmin: false })).toContain('not available');
  });
});

describe('cancellationDetail', () => {
  const base = {
    status: 'APPROVED' as const,
    cancellation: {
      status: 'PENDING' as const,
      requestedAt: '2026-11-25T10:00:00.000Z',
      reason: 'Trip cancelled',
      withdrawn: false,
      approvals: [
        {
          level: 1,
          approverName: 'Mona Hassan',
          approverPosition: 'Lead',
          status: 'PENDING' as const,
          decidedAt: null,
          note: null,
          auto: false,
        },
      ],
      decidedAt: null,
    },
  };

  it('says nothing when no cancellation was asked for', () => {
    expect(cancellationDetail({ status: 'APPROVED', cancellation: null })).toBeNull();
  });

  it('names the manager a cancellation waits for', () => {
    expect(cancellationDetail(base)).toBe('Cancellation waiting for Mona Hassan');
  });

  it('says a request was withdrawn', () => {
    expect(
      cancellationDetail({
        status: 'CANCELLED',
        cancellation: { ...base.cancellation, status: 'APPROVED', withdrawn: true },
      }),
    ).toBe('Withdrawn by the employee');
  });

  it('says the days came back once it went through', () => {
    expect(
      cancellationDetail({
        status: 'CANCELLED',
        cancellation: { ...base.cancellation, status: 'APPROVED' },
      }),
    ).toBe('Cancelled: the days are back in the balance');
  });

  it('names the manager who refused it', () => {
    expect(
      cancellationDetail({
        status: 'APPROVED',
        cancellation: {
          ...base.cancellation,
          status: 'REJECTED',
          approvals: [
            { ...base.cancellation.approvals[0], status: 'REJECTED' as const },
          ],
        },
      }),
    ).toBe('Cancellation rejected by Mona Hassan');
  });
});
