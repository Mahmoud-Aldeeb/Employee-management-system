import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import ApprovalTimeline from '@/components/leave/ApprovalTimeline';
import type { ApprovalStep } from '@/types';
import { renderWithLocale as render } from '../utils/render';

const step = (overrides: Partial<ApprovalStep> = {}): ApprovalStep => ({
  level: 1,
  approverName: 'Mona Hassan',
  approverPosition: 'Team Lead',
  status: 'PENDING',
  decidedAt: null,
  note: null,
  auto: false,
  ...overrides,
});

const SUBMITTED = '2026-11-20T10:00:00.000Z';
const DECIDED = '2026-11-20T12:00:00.000Z';

function renderTimeline(steps: ApprovalStep[], status: 'PENDING' | 'APPROVED' | 'REJECTED') {
  render(<ApprovalTimeline steps={steps} status={status} submittedAt={SUBMITTED} />);
  return screen.getByRole('list', { name: 'Approval progress' });
}

describe('ApprovalTimeline', () => {
  it('shows who approved, who is still deciding and that the request is not final', () => {
    const list = renderTimeline(
      [
        step({ status: 'APPROVED', decidedAt: DECIDED, note: 'Enjoy the trip' }),
        step({ level: 2, approverName: 'Dalia Nasser', approverPosition: 'Head of Product' }),
      ],
      'PENDING',
    );

    expect(within(list).getByText('Request submitted')).toBeInTheDocument();
    expect(within(list).getByText('Mona Hassan')).toBeInTheDocument();
    expect(within(list).getByText('Approved')).toBeInTheDocument();
    expect(within(list).getByText('Note: Enjoy the trip')).toBeInTheDocument();
    expect(within(list).getByText('Dalia Nasser')).toBeInTheDocument();
    expect(within(list).getByText('Waiting for a decision')).toBeInTheDocument();
    expect(within(list).getByText('Final decision')).toBeInTheDocument();
  });

  it('marks the managers after the first one as not reached yet', () => {
    const list = renderTimeline(
      [step(), step({ level: 2, approverName: 'Dalia Nasser' })],
      'PENDING',
    );

    expect(within(list).getByText('Waiting for a decision')).toBeInTheDocument();
    expect(within(list).getByText('Not reached yet')).toBeInTheDocument();
  });

  it('shows the reason of a rejection and closes the request', () => {
    const list = renderTimeline(
      [
        step({ status: 'REJECTED', decidedAt: DECIDED, note: 'Busy period' }),
        step({ level: 2, approverName: 'Dalia Nasser' }),
      ],
      'REJECTED',
    );

    expect(within(list).getByText('Rejected')).toBeInTheDocument();
    expect(within(list).getByText('Note: Busy period')).toBeInTheDocument();
    expect(within(list).getByText('Not needed')).toBeInTheDocument();
    expect(within(list).getByText('Request closed')).toBeInTheDocument();
  });

  it('records an approved request as final', () => {
    const list = renderTimeline(
      [
        step({ status: 'APPROVED', decidedAt: DECIDED }),
        step({ level: 2, approverName: 'Dalia Nasser', status: 'APPROVED', decidedAt: DECIDED }),
      ],
      'APPROVED',
    );

    expect(within(list).getAllByText('Approved')).toHaveLength(2);
    expect(within(list).getByText('Approved and recorded')).toBeInTheDocument();
  });

  it('explains a request that needed no manager', () => {
    const list = renderTimeline(
      [step({ status: 'APPROVED', decidedAt: DECIDED, auto: true, approverName: 'Automatic' })],
      'APPROVED',
    );

    expect(within(list).getByText('Recorded automatically')).toBeInTheDocument();
    expect(within(list).getByText(/no manager above/)).toBeInTheDocument();
  });
});
