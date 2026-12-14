import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { Toaster } from 'react-hot-toast';
import { describe, expect, it, vi } from 'vitest';
import ApprovalsList from '@/components/leave/ApprovalsList';
import type { ApprovalRequest } from '@/types';
import { server } from '../msw/server';
import { renderWithClient } from '../utils/render';

const request = (overrides: Partial<ApprovalRequest> = {}): ApprovalRequest => ({
  id: 'r1',
  type: 'CASUAL',
  startDate: '2026-12-01T00:00:00.000Z',
  endDate: '2026-12-01T00:00:00.000Z',
  reason: 'University graduation ceremony',
  status: 'PENDING',
  createdAt: '2026-11-20T10:00:00.000Z',
  days: 1,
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
  employee: {
    id: 'e2',
    name: 'Reem Shawky',
    department: 'Marketing',
    position: 'Junior Content Designer',
  },
  waitingForMe: true,
  ...overrides,
});

function renderList(
  requests: ApprovalRequest[],
  { onTrack = vi.fn(), onAct = vi.fn() } = {},
) {
  renderWithClient(
    <>
      <ApprovalsList requests={requests} onTrack={onTrack} onAct={onAct} />
      <Toaster />
    </>,
  );
  return { onTrack, onAct };
}

describe('ApprovalsList', () => {
  it('shows who asked, for what and what the manager can do', () => {
    renderList([request()]);

    expect(screen.getByText('Reem Shawky')).toBeInTheDocument();
    expect(screen.getByText('Junior Content Designer · Marketing')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Approve leave for Reem Shawky' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reject leave for Reem Shawky' })).toBeInTheDocument();
  });

  it('approves a request that is waiting for the manager', async () => {
    const user = userEvent.setup();
    let body: unknown;
    server.use(
      http.patch('/api/leave/r1', async ({ request: incoming }) => {
        body = await incoming.json();
        return HttpResponse.json({ success: true });
      }),
    );
    renderList([request()]);

    await user.click(screen.getByRole('button', { name: 'Approve leave for Reem Shawky' }));

    await waitFor(() => expect(body).toEqual({ status: 'APPROVED' }));
    expect(await screen.findByText('Request approved')).toBeInTheDocument();
  });

  it('shows the server message when the decision is refused', async () => {
    const user = userEvent.setup();
    server.use(
      http.patch('/api/leave/r1', () =>
        HttpResponse.json(
          { error: 'This request is not waiting for your approval' },
          { status: 403 },
        ),
      ),
    );
    renderList([request()]);

    await user.click(screen.getByRole('button', { name: 'Approve leave for Reem Shawky' }));

    expect(
      await screen.findByText('This request is not waiting for your approval'),
    ).toBeInTheDocument();
  });

  it('asks for a reason before rejecting and sends it', async () => {
    const user = userEvent.setup();
    let body: unknown;
    server.use(
      http.patch('/api/leave/r1', async ({ request: incoming }) => {
        body = await incoming.json();
        return HttpResponse.json({ success: true });
      }),
    );
    renderList([request()]);

    await user.click(screen.getByRole('button', { name: 'Reject leave for Reem Shawky' }));
    const dialog = await screen.findByRole('dialog', { name: 'Reject request' });
    await user.click(within(dialog).getByRole('button', { name: 'Reject request' }));

    expect(await within(dialog).findByText('Please give a reason')).toBeInTheDocument();
    expect(body).toBeUndefined();

    await user.type(within(dialog).getByLabelText('Reason'), 'Busy period');
    await user.click(within(dialog).getByRole('button', { name: 'Reject request' }));

    await waitFor(() => expect(body).toEqual({ status: 'REJECTED', note: 'Busy period' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Reject request' })).not.toBeInTheDocument(),
    );
  });

  it('offers no decision for a request that is not waiting for the manager', () => {
    renderList([
      request({
        waitingForMe: false,
        approvals: [
          {
            level: 1,
            approverName: 'Salma Farouk',
            approverPosition: 'Senior UI Designer',
            status: 'APPROVED',
            decidedAt: '2026-11-21T10:00:00.000Z',
            note: null,
            auto: false,
          },
          {
            level: 2,
            approverName: 'Khaled Mansour',
            approverPosition: 'Product Engineering Lead',
            status: 'PENDING',
            decidedAt: null,
            note: null,
            auto: false,
          },
        ],
      }),
    ]);

    expect(screen.queryByRole('button', { name: /Approve|Reject/ })).not.toBeInTheDocument();
    expect(screen.getByText('Waiting for Khaled Mansour')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Track' })).toBeInTheDocument();
  });

  it('opens the tracking of a request', async () => {
    const user = userEvent.setup();
    const { onTrack } = renderList([request()]);

    await user.click(screen.getByRole('button', { name: 'Track' }));

    expect(onTrack).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'r1', employeeName: 'Reem Shawky' }),
    );
  });

  it('tells the page before it decides so the tab stays put', async () => {
    const user = userEvent.setup();
    server.use(http.patch('/api/leave/r1', () => HttpResponse.json({ success: true })));
    const { onAct } = renderList([request()]);

    await user.click(screen.getByRole('button', { name: 'Approve leave for Reem Shawky' }));
    await user.click(screen.getByRole('button', { name: 'Reject leave for Reem Shawky' }));

    expect(onAct).toHaveBeenCalledTimes(2);
  });

  it('says when nothing is waiting', () => {
    renderList([]);

    expect(screen.getByText('Nothing is waiting for you')).toBeInTheDocument();
  });

  it('shows a cancellation waiting for the manager and decides it', async () => {
    const user = userEvent.setup();
    let body: unknown;
    let path = '';
    server.use(
      http.patch('/api/leave/r1/cancellation', async ({ request: incoming }) => {
        path = new URL(incoming.url).pathname;
        body = await incoming.json();
        return HttpResponse.json({ success: true });
      }),
    );
    renderList([
      request({
        status: 'APPROVED',
        waitingForMe: false,
        waitingForCancellation: true,
        approvals: [
          {
            level: 1,
            approverName: 'Salma Farouk',
            approverPosition: 'Senior UI Designer',
            status: 'APPROVED',
            decidedAt: '2026-11-21T10:00:00.000Z',
            note: null,
            auto: false,
          },
        ],
        cancellation: {
          status: 'PENDING',
          requestedAt: '2026-11-25T10:00:00.000Z',
          reason: 'Trip cancelled',
          withdrawn: false,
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
          decidedAt: null,
        },
      }),
    ]);

    expect(
      screen.getByText('Cancellation waiting for Salma Farouk'),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: 'Approve cancellation for Reem Shawky' }),
    );

    await waitFor(() => expect(body).toEqual({ status: 'APPROVED' }));
    expect(path).toBe('/api/leave/r1/cancellation');
    expect(await screen.findByText('Cancellation approved')).toBeInTheDocument();
  });

  it('asks for a reason before rejecting a cancellation', async () => {
    const user = userEvent.setup();
    let body: unknown;
    server.use(
      http.patch('/api/leave/r1/cancellation', async ({ request: incoming }) => {
        body = await incoming.json();
        return HttpResponse.json({ success: true });
      }),
    );
    renderList([
      request({
        status: 'APPROVED',
        waitingForMe: false,
        waitingForCancellation: true,
        cancellation: {
          status: 'PENDING',
          requestedAt: '2026-11-25T10:00:00.000Z',
          reason: 'Trip cancelled',
          withdrawn: false,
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
          decidedAt: null,
        },
      }),
    ]);

    await user.click(
      screen.getByRole('button', { name: 'Reject cancellation for Reem Shawky' }),
    );
    const dialog = await screen.findByRole('dialog', { name: 'Reject request' });
    await user.type(within(dialog).getByLabelText('Reason'), 'Too late to change');
    await user.click(within(dialog).getByRole('button', { name: 'Reject request' }));

    await waitFor(() =>
      expect(body).toEqual({ status: 'REJECTED', note: 'Too late to change' }),
    );
  });
});
