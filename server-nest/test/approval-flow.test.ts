import { describe, expect, it } from 'vitest';
import { LeaveStatus } from '../src/common/enums/leave-status.enum.js';
import type { ManagerRef } from '../src/employees/manager-hierarchy.js';
import {
  ADMIN_REVIEWER,
  currentStepOf,
  decideApproval,
  forceApproval,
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
    const flow = openApprovals(chain);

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

  it('waits for an admin when nobody is above the employee', () => {
    const flow = openApprovals([]);

    expect(flow.status).toBe(LeaveStatus.PENDING);
    expect(flow.currentApproverId).toBeNull();
    expect(flow.steps).toEqual([
      expect.objectContaining({
        level: 1,
        approverId: null,
        approverName: ADMIN_REVIEWER,
        status: LeaveStatus.PENDING,
        decidedAt: null,
        auto: false,
      }),
    ]);
  });
});

describe('decideApproval', () => {
  it('passes the request to the next manager after an approval', () => {
    const { steps } = openApprovals(chain);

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
      openApprovals(chain).steps,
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
      openApprovals(chain).steps,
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
    const { steps } = openApprovals(chain);

    decideApproval(steps, LeaveStatus.APPROVED, null, LATER);

    expect(steps[0].status).toBe(LeaveStatus.PENDING);
  });

  it('closes the admin step when someone decides it', () => {
    const flow = decideApproval(
      openApprovals([]).steps,
      LeaveStatus.APPROVED,
      null,
      LATER,
    );

    expect(flow.status).toBe(LeaveStatus.APPROVED);
    expect(flow.currentApproverId).toBeNull();
  });

  it('refuses to decide a request with no waiting step', () => {
    const { steps } = decideApproval(
      openApprovals([person('m1', 'Mona')]).steps,
      LeaveStatus.APPROVED,
      null,
      LATER,
    );

    expect(() =>
      decideApproval(steps, LeaveStatus.APPROVED, null, LATER),
    ).toThrow('No step is waiting for a decision');
  });
});

describe('forceApproval', () => {
  const opened = openApprovals(chain);

  it('closes the chain with the decision of whoever stepped in', () => {
    const forced = forceApproval(
      opened.steps,
      LeaveStatus.APPROVED,
      'Confirmed by HR',
      LATER,
      'admin@ems.test',
    );

    expect(forced.status).toBe(LeaveStatus.APPROVED);
    expect(forced.currentApproverId).toBeNull();
    expect(forced.steps).toHaveLength(1);
    expect(forced.steps[0]).toMatchObject({
      level: 1,
      approverName: 'admin@ems.test',
      status: LeaveStatus.APPROVED,
      note: 'Confirmed by HR',
      decidedAt: LATER,
    });
  });

  it('keeps the steps that were already decided', () => {
    const first = decideApproval(
      opened.steps,
      LeaveStatus.APPROVED,
      null,
      NOW,
    );
    const forced = forceApproval(
      first.steps,
      LeaveStatus.REJECTED,
      null,
      LATER,
      'admin@ems.test',
    );

    expect(forced.status).toBe(LeaveStatus.REJECTED);
    expect(forced.steps.map((step) => [step.approverName, step.status])).toEqual(
      [
        ['Mona', LeaveStatus.APPROVED],
        ['admin@ems.test', LeaveStatus.REJECTED],
      ],
    );
  });

  it('needs a step that is still waiting', () => {
    const first = decideApproval(opened.steps, LeaveStatus.APPROVED, null, NOW);
    const done = decideApproval(first.steps, LeaveStatus.APPROVED, null, LATER);

    expect(() =>
      forceApproval(done.steps, LeaveStatus.APPROVED, null, LATER, 'admin'),
    ).toThrow('No step is waiting for a decision');
  });
});
