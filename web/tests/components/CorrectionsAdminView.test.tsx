import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import CorrectionsAdminView from '@/components/attendance/CorrectionsAdminView';
import type { CorrectionOverview } from '@/types';
import { server } from '../msw/server';
import { renderWithClient } from '../utils/render';

const pending: CorrectionOverview = {
  id: 'c1',
  type: 'MISSING_CHECK_OUT',
  date: '2026-12-01T00:00:00.000Z',
  reason: 'I forgot to clock out after the content review',
  evidenceUrl: 'https://example.com/t/1',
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
  employee: { id: 'e2', name: 'Reem Shawky', department: 'Marketing', position: 'Junior Content Designer' },
};

const approved: CorrectionOverview = {
  ...pending,
  id: 'c2',
  status: 'APPROVED',
  approvals: [
    {
      level: 1,
      approverName: 'Khaled Mansour',
      approverPosition: 'Product Engineering Lead',
      status: 'APPROVED',
      decidedAt: '2026-12-02T10:00:00.000Z',
      note: null,
      auto: false,
    },
  ],
  previous: {
    checkIn: '2026-12-01T07:00:00.000Z',
    checkOut: '2026-12-01T11:00:00.000Z',
    status: 'LATE',
    workingHours: 4,
    dayType: 'Half Day',
    autoClosed: true,
  },
  applied: {
    checkIn: '2026-12-01T07:00:00.000Z',
    checkOut: '2026-12-01T15:30:00.000Z',
    status: 'PRESENT',
    workingHours: 8.5,
    dayType: 'Full Day',
    autoClosed: false,
  },
  employee: { id: 'e3', name: 'Salma Farouk', department: 'Design', position: 'Senior UI Designer' },
};

function serveAll(seen: URLSearchParams[] = []) {
  return http.get('/api/attendance/corrections/all', ({ request }) => {
    const params = new URL(request.url).searchParams;
    seen.push(params);
    const status = params.get('status');
    const rows = [pending, approved].filter((row) => !status || row.status === status);
    return HttpResponse.json({ data: rows });
  });
}

describe('CorrectionsAdminView', () => {
  it('lists every request with who it is waiting for and a decision on the pending ones', async () => {
    server.use(serveAll());
    renderWithClient(<CorrectionsAdminView />);

    expect(await screen.findByText('Reem Shawky')).toBeInTheDocument();
    expect(screen.getByText('Waiting for Salma Farouk')).toBeInTheDocument();
    expect(screen.getByText('Salma Farouk')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Approve correction for Reem Shawky' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Approve correction for Salma Farouk' }),
    ).not.toBeInTheDocument();
  });

  it('lets an admin approve a correction the manager has not answered', async () => {
    const user = userEvent.setup();
    let rows = [pending, approved];
    server.use(
      http.get('/api/attendance/corrections/all', () =>
        HttpResponse.json({ data: rows }),
      ),
      http.patch('/api/attendance/corrections/c1', () => {
        rows = [{ ...pending, status: 'APPROVED' }, approved];
        return HttpResponse.json({ success: true });
      }),
    );
    renderWithClient(<CorrectionsAdminView />);

    await user.click(
      await screen.findByRole('button', { name: 'Approve correction for Reem Shawky' }),
    );

    await waitFor(() =>
      expect(
        screen.queryByRole('button', { name: 'Approve correction for Reem Shawky' }),
      ).not.toBeInTheDocument(),
    );
  });

  it('asks for a reason before an admin rejects a correction', async () => {
    const user = userEvent.setup();
    server.use(serveAll());
    renderWithClient(<CorrectionsAdminView />);

    await user.click(
      await screen.findByRole('button', { name: 'Reject correction for Reem Shawky' }),
    );

    const dialog = await screen.findByRole('dialog', { name: 'Reject request' });
    await user.click(within(dialog).getByRole('button', { name: 'Reject request' }));
    expect(await within(dialog).findByText('Please give a reason')).toBeInTheDocument();
  });

  it('asks the API only for requests that have waited long enough', async () => {
    const user = userEvent.setup();
    const seen: URLSearchParams[] = [];
    server.use(serveAll(seen));
    renderWithClient(<CorrectionsAdminView />);

    await user.selectOptions(
      await screen.findByLabelText('Filter by how long a request has waited'),
      '7',
    );

    await waitFor(() => expect(seen.at(-1)?.get('waitingDays')).toBe('7'));
  });

  it('filters by status through the API', async () => {
    const user = userEvent.setup();
    const seen: URLSearchParams[] = [];
    server.use(serveAll(seen));
    renderWithClient(<CorrectionsAdminView />);

    await user.selectOptions(await screen.findByLabelText('Filter by status'), 'APPROVED');

    await waitFor(() => expect(seen.at(-1)?.get('status')).toBe('APPROVED'));
    await waitFor(() => expect(screen.queryByText('Reem Shawky')).not.toBeInTheDocument());
  });

  it('shows the progress of a request and what changed in the attendance', async () => {
    const user = userEvent.setup();
    server.use(serveAll());
    renderWithClient(<CorrectionsAdminView />);

    await screen.findByText('Reem Shawky');
    await user.click(screen.getAllByRole('button', { name: 'Track' })[1]);

    const dialog = await screen.findByRole('dialog', { name: 'Track correction' });
    expect(within(dialog).getByText('Khaled Mansour')).toBeInTheDocument();
    expect(within(dialog).getByText('Approved')).toBeInTheDocument();
    expect(within(dialog).getByText('09:00 → 13:00 · 4h 0m (closed automatically)')).toBeInTheDocument();
    expect(within(dialog).getByText('09:00 → 17:30 · 8h 30m')).toBeInTheDocument();
    expect(within(dialog).getByRole('link', { name: 'Open the link they attached' })).toHaveAttribute(
      'href',
      'https://example.com/t/1',
    );
  });

  it('says so when there is nothing to show', async () => {
    server.use(http.get('/api/attendance/corrections/all', () => HttpResponse.json({ data: [] })));
    renderWithClient(<CorrectionsAdminView />);

    expect(await screen.findByText('No correction requests found')).toBeInTheDocument();
  });

  it('shows a message when the requests cannot be loaded', async () => {
    server.use(
      http.get('/api/attendance/corrections/all', () =>
        HttpResponse.json({ error: 'Failed' }, { status: 500 }),
      ),
    );
    renderWithClient(<CorrectionsAdminView />);

    expect(await screen.findByText('Failed to load corrections')).toBeInTheDocument();
  });
});
