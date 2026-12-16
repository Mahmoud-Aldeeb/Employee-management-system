import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { format, parseISO } from 'date-fns';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import AttendanceView from '@/components/attendance/AttendanceView';
import { latestWorkday } from '@/lib/corrections';
import { cairoDateKey } from '@/lib/dates';
import type {
  AttendanceCorrection,
  AttendanceRecord,
  CorrectionApproval,
} from '@/types';
import { correctionApprovals, myCorrections } from '../msw/handlers';
import { server } from '../msw/server';
import { renderWithClient } from '../utils/render';

const recent = latestWorkday(cairoDateKey());
const earlier = latestWorkday(recent);

const record = (key: string, overrides: Partial<AttendanceRecord> = {}): AttendanceRecord => ({
  _id: `a-${key}`,
  employeeId: 'e1',
  date: `${key}T00:00:00.000Z`,
  checkIn: `${key}T07:00:00.000Z`,
  checkOut: `${key}T15:00:00.000Z`,
  status: 'PRESENT',
  workingHours: 8,
  dayType: 'Full Day',
  ...overrides,
});

const correction = (key: string): AttendanceCorrection => ({
  id: 'c1',
  type: 'WRONG_TIME',
  date: `${key}T00:00:00.000Z`,
  reason: 'I clocked in late by mistake',
  evidenceUrl: null,
  proposedCheckIn: `${key}T06:40:00.000Z`,
  proposedCheckOut: null,
  status: 'PENDING',
  createdAt: '2026-12-02T08:00:00.000Z',
  approvals: [
    {
      level: 1,
      approverName: 'Khaled Mansour',
      approverPosition: 'Product Engineering Lead',
      status: 'PENDING',
      decidedAt: null,
      note: null,
      auto: false,
    },
  ],
  previous: null,
  applied: null,
});

const incoming: CorrectionApproval = {
  ...correction(recent),
  id: 'c2',
  reason: 'I forgot to clock out after the content review',
  employee: { id: 'e2', name: 'Reem Shawky', department: 'Marketing', position: 'Junior Content Designer' },
  waitingForMe: true,
};

function serve({
  records = [record(recent)],
  corrections = [] as AttendanceCorrection[],
  inbox = [] as CorrectionApproval[],
  isDeleted = false,
} = {}) {
  server.use(
    http.get('/api/attendance', () =>
      HttpResponse.json({ data: records, employee: { isDeleted } }),
    ),
    myCorrections(corrections),
    correctionApprovals(inbox),
  );
}

describe('AttendanceView corrections', () => {
  it('offers a correction only for recent workdays without a pending request', async () => {
    serve({
      records: [record(recent), record(earlier), record('2020-01-05')],
      corrections: [correction(earlier)],
    });
    renderWithClient(<AttendanceView />);

    const tab = await screen.findByRole('tab', { name: /My corrections/ });
    await within(tab).findByText('1');

    expect(
      screen.getByRole('button', {
        name: `Request a correction for ${format(parseISO(recent), 'MMM dd, yyyy')}`,
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', {
        name: `Request a correction for ${format(parseISO(earlier), 'MMM dd, yyyy')}`,
      }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Request a correction for Jan 05, 2020' }),
    ).not.toBeInTheDocument();
  });

  it('opens the form with the day and the problem that the row suggests', async () => {
    const user = userEvent.setup();
    serve({ records: [record(recent, { autoClosed: true })] });
    renderWithClient(<AttendanceView />);

    await user.click(
      await screen.findByRole('button', {
        name: `Request a correction for ${format(parseISO(recent), 'MMM dd, yyyy')}`,
      }),
    );

    const dialog = await screen.findByRole('dialog', { name: 'Request a correction' });
    expect(within(dialog).getByLabelText('What happened?')).toHaveValue('MISSING_CHECK_OUT');
    expect(within(dialog).getByLabelText('Day')).toHaveValue(recent);
  });

  it('lets the employee ask for a correction without picking a row', async () => {
    const user = userEvent.setup();
    serve();
    renderWithClient(<AttendanceView />);

    await user.click(await screen.findByRole('button', { name: 'Request correction' }));

    expect(await screen.findByRole('dialog', { name: 'Request a correction' })).toBeInTheDocument();
  });

  it('shows what the employee asked for and who it is waiting for', async () => {
    const user = userEvent.setup();
    serve({ corrections: [correction(earlier)] });
    renderWithClient(<AttendanceView />);

    await user.click(await screen.findByRole('tab', { name: /My corrections/ }));

    expect(await screen.findByText('Waiting for Khaled Mansour')).toBeInTheDocument();
    expect(screen.getByText('PENDING')).toBeInTheDocument();
  });

  it('marks days that the system closed or a manager corrected', async () => {
    serve({
      records: [record(recent, { autoClosed: true }), record(earlier, { corrected: true })],
    });
    renderWithClient(<AttendanceView />);

    expect(await screen.findByText('Auto-closed')).toBeInTheDocument();
    expect(screen.getByText('Corrected')).toBeInTheDocument();
  });

  it('shows no approvals tab to someone without a team', async () => {
    serve();
    renderWithClient(<AttendanceView />);

    await screen.findByRole('tab', { name: /My corrections/ });

    expect(screen.queryByRole('tab', { name: /Needs my approval/ })).not.toBeInTheDocument();
  });

  it('shows the requests that wait for a manager', async () => {
    const user = userEvent.setup();
    serve({ inbox: [incoming] });
    renderWithClient(<AttendanceView />);

    const tab = await screen.findByRole('tab', { name: /Needs my approval/ });
    expect(within(tab).getByText('1')).toBeInTheDocument();
    await user.click(tab);

    expect(await screen.findByText('Reem Shawky')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Approve correction for Reem Shawky' }),
    ).toBeInTheDocument();
  });

  it('explains that an administrator without an employee profile has no attendance', async () => {
    let correctionRequests = 0;
    server.use(
      http.get('/api/attendance', () =>
        HttpResponse.json({ error: 'Employee not found' }, { status: 404 }),
      ),
      http.get('/api/attendance/corrections', () => {
        correctionRequests += 1;
        return HttpResponse.json({ data: [] });
      }),
      http.get('/api/attendance/corrections/approvals', () => {
        correctionRequests += 1;
        return HttpResponse.json({ data: [] });
      }),
    );
    renderWithClient(<AttendanceView />);

    expect(
      await screen.findByText(
        'Administrator accounts do not have an employee profile, so there is no attendance to show.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText('Failed to load attendance')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Request correction' })).not.toBeInTheDocument();
    expect(correctionRequests).toBe(0);
  });

  it('keeps the correction actions away from a deactivated account', async () => {
    serve({ isDeleted: true });
    renderWithClient(<AttendanceView />);

    await screen.findByRole('tab', { name: /My corrections/ });

    expect(screen.queryByRole('button', { name: 'Request correction' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Request a correction for/ })).not.toBeInTheDocument();
  });
});
