import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { Toaster } from 'react-hot-toast';
import { describe, expect, it, vi } from 'vitest';
import CorrectionApprovalsList from '@/components/attendance/CorrectionApprovalsList';
import type { CorrectionApproval } from '@/types';
import { server } from '../msw/server';
import { renderWithClient } from '../utils/render';

const request = (overrides: Partial<CorrectionApproval> = {}): CorrectionApproval => ({
  id: 'c1',
  type: 'MISSING_CHECK_OUT',
  date: '2026-12-01T00:00:00.000Z',
  reason: 'I forgot to clock out after the content review',
  evidenceUrl: null,
  proposedCheckIn: null,
  proposedCheckOut: '2026-12-01T15:30:00.000Z',
  status: 'PENDING',
  createdAt: '2026-12-02T08:00:00.000Z',
  approvals: [
    {
      level: 1,
      approverName: 'Salma Farouk',
      approverPosition: 'Senior UI Designer',
      status: 'PENDING',
      decidedAt: null,
      note: null,
      auto: false,
    },
  ],
  previous: null,
  applied: null,
  employee: {
    id: 'e2',
    name: 'Reem Shawky',
    department: 'Marketing',
    position: 'Junior Content Designer',
  },
  waitingForMe: true,
  ...overrides,
});

function renderList(requests: CorrectionApproval[], onTrack = vi.fn()) {
  renderWithClient(
    <>
      <CorrectionApprovalsList requests={requests} onTrack={onTrack} />
      <Toaster />
    </>,
  );
  return onTrack;
}

describe('CorrectionApprovalsList', () => {
  it('shows who asked, what they want changed and the decision buttons', () => {
    renderList([request()]);

    expect(screen.getByText('Reem Shawky')).toBeInTheDocument();
    expect(screen.getByText('Forgot to clock out')).toBeInTheDocument();
    expect(screen.getByText('Out 17:30')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Approve correction for Reem Shawky' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reject correction for Reem Shawky' })).toBeInTheDocument();
  });

  it('approves a correction that is waiting for the manager', async () => {
    const user = userEvent.setup();
    let body: unknown;
    server.use(
      http.patch('/api/attendance/corrections/c1', async ({ request: incoming }) => {
        body = await incoming.json();
        return HttpResponse.json({ success: true });
      }),
    );
    renderList([request()]);

    await user.click(screen.getByRole('button', { name: 'Approve correction for Reem Shawky' }));

    await waitFor(() => expect(body).toEqual({ status: 'APPROVED' }));
    expect(await screen.findByText('Correction approved')).toBeInTheDocument();
  });

  it('asks for a reason before rejecting and sends it', async () => {
    const user = userEvent.setup();
    let body: unknown;
    server.use(
      http.patch('/api/attendance/corrections/c1', async ({ request: incoming }) => {
        body = await incoming.json();
        return HttpResponse.json({ success: true });
      }),
    );
    renderList([request()]);

    await user.click(screen.getByRole('button', { name: 'Reject correction for Reem Shawky' }));
    const dialog = await screen.findByRole('dialog', { name: 'Reject request' });
    await user.click(within(dialog).getByRole('button', { name: 'Reject request' }));

    expect(await within(dialog).findByText('Please give a reason')).toBeInTheDocument();
    expect(body).toBeUndefined();

    await user.type(within(dialog).getByLabelText('Reason'), 'You left at 15:00');
    await user.click(within(dialog).getByRole('button', { name: 'Reject request' }));

    await waitFor(() => expect(body).toEqual({ status: 'REJECTED', note: 'You left at 15:00' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Reject request' })).not.toBeInTheDocument(),
    );
  });

  it('shows the server message when the decision is refused', async () => {
    const user = userEvent.setup();
    server.use(
      http.patch('/api/attendance/corrections/c1', () =>
        HttpResponse.json(
          { error: 'This correction can no longer be applied: This day already has a check-out' },
          { status: 400 },
        ),
      ),
    );
    renderList([request()]);

    await user.click(screen.getByRole('button', { name: 'Approve correction for Reem Shawky' }));

    expect(await screen.findByText(/can no longer be applied/)).toBeInTheDocument();
  });

  it('offers no decision for a request that was already decided', () => {
    renderList([request({ waitingForMe: false, status: 'APPROVED' })]);

    expect(screen.queryByRole('button', { name: /Approve|Reject/ })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Track' })).toBeInTheDocument();
  });

  it('opens the tracking of a request', async () => {
    const user = userEvent.setup();
    const onTrack = renderList([request()]);

    await user.click(screen.getByRole('button', { name: 'Track' }));

    expect(onTrack).toHaveBeenCalledWith(
      expect.objectContaining({ employeeName: 'Reem Shawky' }),
    );
  });

  it('says when nothing is waiting', () => {
    renderList([]);

    expect(screen.getByText('Nothing is waiting for you')).toBeInTheDocument();
  });
});
