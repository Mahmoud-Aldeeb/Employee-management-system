import { describe, expect, it } from 'vitest';
import { LeaveStatus } from '../src/common/enums/leave-status.enum.js';
import type { ManagerRef } from '../src/employees/manager-hierarchy.js';
import {
  AUTOMATIC_APPROVER,
  currentStepOf,
  decideApproval,
  openApprovals,
} from '../src/leave/approval-flow.js';

const NOW = new Date('2026-12-01T10:00:00.000Z');
const LATER = new Date('2026-12-01T15:00:00.000Z');

const person = (id: string, name: string): ManagerRef => ({
  employeeId: id,
  userId: `u-${id}`,
  name,
  position: 'Lead',
});

const chain = [person('m1', 'Mona'), person('m2', 'Dalia')];

describe('openApprovals', () => {
  it('opens one pending step per manager and waits for the first', () => {
    const flow = openApprovals(chain, NOW);

    expect(flow.status).toBe(LeaveStatus.PENDING);
    expect(flow.currentApproverId).toBe('m1');
    expect(flow.steps.map((step) => [step.level, step.approverName])).toEqual([
      [1, 'Mona'],
      [2, 'Dalia'],
    ]);
    expect(flow.steps.every((step) => step.status === LeaveStatus.PENDING)).toBe(
      true,
    );
    expect(flow.steps.every((step) => !step.auto)).toBe(true);
  });

  it('approves automatically when nobody is above the employee', () => {
    const flow = openApprovals([], NOW);

    expect(flow.status).toBe(LeaveStatus.APPROVED);
    expect(flow.currentApproverId).toBeNull();
    expect(flow.steps).toEqual([
      expect.objectContaining({
        level: 1,
        approverId: null,
        approverName: AUTOMATIC_APPROVER,
        status: LeaveStatus.APPROVED,
        decidedAt: NOW,
        auto: true,
      }),
    ]);
  });
});

describe('decideApproval', () => {
  it('passes the request to the next manager after an approval', () => {
    const { steps } = openApprovals(chain, NOW);

    const flow = decideApproval(steps, LeaveStatus.APPROVED, 'Fine', LATER);

    expect(flow.status).toBe(LeaveStatus.PENDING);
    expect(flow.currentApproverId).toBe('m2');
    expect(flow.steps[0]).toMatchObject({
      status: LeaveStatus.APPROVED,
      decidedAt: LATER,
      note: 'Fine',
    });
    expect(flow.steps[1].status).toBe(LeaveStatus.PENDING);
  });

  it('approves the request after the last manager approves', () => {
    const first = decideApproval(
      openApprovals(chain, NOW).steps,
      LeaveStatus.APPROVED,
      null,
      LATER,
    );

    const last = decideApproval(first.steps, LeaveStatus.APPROVED, null, LATER);

    expect(last.status).toBe(LeaveStatus.APPROVED);
    expect(last.currentApproverId).toBeNull();
    expect(currentStepOf(last.steps)).toBeUndefined();
  });

  it('closes the request at the first rejection and leaves later steps untouched', () => {
    const flow = decideApproval(
      openApprovals(chain, NOW).steps,
      LeaveStatus.REJECTED,
      'Busy period',
      LATER,
    );

    expect(flow.status).toBe(LeaveStatus.REJECTED);
    expect(flow.currentApproverId).toBeNull();
    expect(flow.steps[0]).toMatchObject({
      status: LeaveStatus.REJECTED,
      note: 'Busy period',
    });
    expect(flow.steps[1]).toMatchObject({
      status: LeaveStatus.PENDING,
      decidedAt: null,
    });
  });

  it('does not change the steps it was given', () => {
    const { steps } = openApprovals(chain, NOW);

    decideApproval(steps, LeaveStatus.APPROVED, null, LATER);

    expect(steps[0].status).toBe(LeaveStatus.PENDING);
  });

  it('refuses to decide a request with no waiting step', () => {
    const { steps } = openApprovals([], NOW);

    expect(() =>
      decideApproval(steps, LeaveStatus.APPROVED, null, LATER),
    ).toThrow('No step is waiting for a decision');
  });
});
