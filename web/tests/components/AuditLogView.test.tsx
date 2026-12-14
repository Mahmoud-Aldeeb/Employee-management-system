import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import AuditLogView from '@/components/audit-log/AuditLogView';
import type { AuditLogEntry, AuditLogPage } from '@/types';
import { observedCount, scrollToEnd } from '../mocks/intersection';
import { server } from '../msw/server';
import { renderWithClient } from '../utils/render';

const entry = (overrides: Partial<AuditLogEntry> = {}): AuditLogEntry => ({
  id: 'a1',
  action: 'SALARY_UPDATED',
  actorId: 'u1',
  actorEmail: 'admin@test.local',
  targetId: 'e1',
  targetLabel: 'Salma Farouk',
  changes: [{ field: 'basicSalary', from: 6000, to: 6500 }],
  createdAt: '2026-01-15T22:30:00.000Z',
  ...overrides,
});

const pageOf = (
  data: AuditLogEntry[],
  overrides: Partial<AuditLogPage> = {},
): AuditLogPage => ({
  data,
  nextCursor: null,
  total: data.length,
  ...overrides,
});

const firstPage = () => pageOf([entry()], { nextCursor: 'c2', total: 21 });
const secondPage = () =>
  pageOf([entry({ id: 'a2', targetLabel: 'Tamer Wahba' })], { total: undefined });

const respondInPages = (params: URLSearchParams) =>
  params.get('cursor') === 'c2' ? secondPage() : firstPage();

async function scrollDown() {
  await waitFor(() => expect(observedCount()).toBeGreaterThan(0));
  act(() => scrollToEnd());
}

function serveAudit(
  respond: (params: URLSearchParams) => AuditLogPage,
  seen: URLSearchParams[] = [],
) {
  return http.get('/api/audit-logs', ({ request }) => {
    const params = new URL(request.url).searchParams;
    seen.push(params);
    return HttpResponse.json(respond(params));
  });
}

describe('AuditLogView', () => {
  it('shows who did what, to whom, with the values before and after', async () => {
    server.use(serveAudit(() => pageOf([entry()])));
    renderWithClient(<AuditLogView />);

    const entries = await screen.findByRole('region', { name: 'Audit entries' });

    expect(within(entries).getByText('Salary updated')).toBeInTheDocument();
    expect(within(entries).getByText('Salma Farouk')).toBeInTheDocument();
    expect(within(entries).getByText('Basic salary: 6000 → 6500')).toBeInTheDocument();
    expect(within(entries).getByText('admin@test.local')).toBeInTheDocument();
    expect(within(entries).getByText('16 Jan 2026 · 00:30')).toBeInTheDocument();
  });

  it('sends the type, search and date filters to the API', async () => {
    const user = userEvent.setup();
    const seen: URLSearchParams[] = [];
    server.use(serveAudit(() => pageOf([entry()]), seen));
    renderWithClient(<AuditLogView />);
    await screen.findByRole('region', { name: 'Audit entries' });

    await user.selectOptions(screen.getByLabelText('Event type'), 'LEAVE_APPROVED');
    await user.type(screen.getByLabelText('Search'), 'Salma');
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-01-01' } });
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-01-31' } });

    await waitFor(() => {
      const last = seen.at(-1);
      expect(last?.get('action')).toBe('LEAVE_APPROVED');
      expect(last?.get('search')).toBe('Salma');
      expect(last?.get('from')).toBe('2026-01-01');
      expect(last?.get('to')).toBe('2026-01-31');
      expect(last?.has('cursor')).toBe(false);
      expect(last?.get('limit')).toBe('20');
    });
  });

  it('loads the next events when the end of the list is reached', async () => {
    const seen: URLSearchParams[] = [];
    server.use(serveAudit(respondInPages, seen));
    renderWithClient(<AuditLogView />);

    expect(await screen.findByText('Salma Farouk')).toBeInTheDocument();
    expect(screen.getByText('21 events')).toBeInTheDocument();
    expect(screen.queryByText('Tamer Wahba')).not.toBeInTheDocument();

    await scrollDown();

    expect(await screen.findByText('Tamer Wahba')).toBeInTheDocument();
    expect(screen.getByText('Salma Farouk')).toBeInTheDocument();
    expect(seen.at(-1)?.get('cursor')).toBe('c2');
    expect(await screen.findByText("You've reached the end")).toBeInTheDocument();
  });

  it('starts again from the top when a filter changes', async () => {
    const user = userEvent.setup();
    const seen: URLSearchParams[] = [];
    server.use(serveAudit(respondInPages, seen));
    renderWithClient(<AuditLogView />);

    await screen.findByText('Salma Farouk');
    await scrollDown();
    await screen.findByText('Tamer Wahba');

    await user.selectOptions(screen.getByLabelText('Event type'), 'LEAVE_REJECTED');

    await waitFor(() => {
      expect(seen.at(-1)?.get('action')).toBe('LEAVE_REJECTED');
      expect(seen.at(-1)?.has('cursor')).toBe(false);
    });
    await waitFor(() => expect(screen.queryByText('Tamer Wahba')).not.toBeInTheDocument());
  });

  it('offers a retry when the next events cannot be loaded', async () => {
    const user = userEvent.setup();
    let failing = true;
    server.use(
      http.get('/api/audit-logs', ({ request }) => {
        const cursor = new URL(request.url).searchParams.get('cursor');
        if (cursor === 'c2' && failing) {
          return HttpResponse.json({ error: 'Failed' }, { status: 500 });
        }
        return HttpResponse.json(cursor === 'c2' ? secondPage() : firstPage());
      }),
    );
    renderWithClient(<AuditLogView />);
    await screen.findByText('Salma Farouk');

    await scrollDown();
    expect(await screen.findByText('Could not load more.')).toBeInTheDocument();
    expect(screen.getByText('Salma Farouk')).toBeInTheDocument();

    failing = false;
    await user.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByText('Tamer Wahba')).toBeInTheDocument();
  });

  it('clears every filter at once', async () => {
    const user = userEvent.setup();
    const seen: URLSearchParams[] = [];
    server.use(serveAudit(() => pageOf([entry()]), seen));
    renderWithClient(<AuditLogView />);
    await screen.findByRole('region', { name: 'Audit entries' });

    await user.selectOptions(screen.getByLabelText('Event type'), 'LEAVE_REJECTED');
    await user.click(screen.getByRole('button', { name: 'Clear filters' }));

    expect(screen.getByLabelText('Event type')).toHaveValue('');
    expect(screen.queryByRole('button', { name: 'Clear filters' })).not.toBeInTheDocument();
    await waitFor(() => expect(seen.at(-1)?.has('action')).toBe(false));
  });

  it('says so when there is no activity', async () => {
    server.use(serveAudit(() => pageOf([])));
    renderWithClient(<AuditLogView />);

    expect(await screen.findByText('No activity found')).toBeInTheDocument();
  });

  it('shows a fallback message when the request fails', async () => {
    server.use(
      http.get('/api/audit-logs', () =>
        HttpResponse.json({ error: 'Failed' }, { status: 500 }),
      ),
    );
    renderWithClient(<AuditLogView />);

    expect(await screen.findByText('Failed to load the audit log')).toBeInTheDocument();
  });
});