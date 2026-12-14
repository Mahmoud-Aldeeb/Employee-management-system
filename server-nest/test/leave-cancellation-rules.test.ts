import { describe, expect, it } from 'vitest';
import { LeaveStatus } from '../src/common/enums/leave-status.enum.js';
import {
  cancellationRequestProblem,
  tidyCancellationReason,
  withdrawalProblem,
} from '../src/leave/cancellation.js';

const today = new Date('2026-12-14T00:00:00.000Z');
const later = new Date('2026-12-20T00:00:00.000Z');
const started = new Date('2026-12-10T00:00:00.000Z');

describe('withdrawing a request', () => {
  it('is allowed while the request is still waiting', () => {
    expect(
      withdrawalProblem({ status: LeaveStatus.PENDING, startDate: later }),
    ).toBeNull();
  });

  it('is refused once the request was decided', () => {
    expect(
      withdrawalProblem({ status: LeaveStatus.APPROVED, startDate: later }),
    ).toBe('Only a request that is still waiting for approval can be withdrawn');
    expect(
      withdrawalProblem({ status: LeaveStatus.REJECTED, startDate: later }),
    ).toBe('Only a request that is still waiting for approval can be withdrawn');
  });

  it('is refused twice', () => {
    expect(
      withdrawalProblem({ status: LeaveStatus.CANCELLED, startDate: later }),
    ).toBe('This request is already cancelled');
  });
});

describe('cancelling an approved leave', () => {
  it('is allowed before it starts', () => {
    expect(
      cancellationRequestProblem(
        { status: LeaveStatus.APPROVED, startDate: later, cancellation: null },
        today,
      ),
    ).toBeNull();
  });

  it('is refused for a request that was never approved', () => {
    expect(
      cancellationRequestProblem(
        { status: LeaveStatus.PENDING, startDate: later },
        today,
      ),
    ).toBe('This request is still waiting for approval: withdraw it instead');
    expect(
      cancellationRequestProblem(
        { status: LeaveStatus.REJECTED, startDate: later },
        today,
      ),
    ).toBe('Only an approved leave can be cancelled');
  });

  it('waits for the decision that is already open', () => {
    expect(
      cancellationRequestProblem(
        {
          status: LeaveStatus.APPROVED,
          startDate: later,
          cancellation: { status: LeaveStatus.PENDING },
        },
        today,
      ),
    ).toBe('A cancellation of this leave is already waiting for approval');
  });

  it('can be asked again after a rejection', () => {
    expect(
      cancellationRequestProblem(
        {
          status: LeaveStatus.APPROVED,
          startDate: later,
          cancellation: { status: LeaveStatus.REJECTED },
        },
        today,
      ),
    ).toBeNull();
  });

  it('is refused once the leave has started', () => {
    expect(
      cancellationRequestProblem(
        { status: LeaveStatus.APPROVED, startDate: started },
        today,
      ),
    ).toBe('A leave that has already started cannot be cancelled');
  });

  it('is refused for a leave that is already cancelled', () => {
    expect(
      cancellationRequestProblem(
        { status: LeaveStatus.CANCELLED, startDate: later },
        today,
      ),
    ).toBe('This leave is already cancelled');
  });
});

describe('the reason', () => {
  it('is trimmed and capped', () => {
    expect(tidyCancellationReason('  family trip  ')).toBe('family trip');
    expect(tidyCancellationReason(undefined)).toBe('');
    expect(tidyCancellationReason('x'.repeat(400))).toHaveLength(300);
  });
});
