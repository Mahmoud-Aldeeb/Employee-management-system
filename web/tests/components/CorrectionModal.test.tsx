import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { addDays, format, getDay, parseISO } from 'date-fns';
import { http, HttpResponse } from 'msw';
import { Toaster } from 'react-hot-toast';
import { describe, expect, it, vi } from 'vitest';
import CorrectionModal from '@/components/attendance/CorrectionModal';
import { latestWorkday, windowStart } from '@/lib/corrections';
import { cairoDateKey } from '@/lib/dates';
import { server } from '../msw/server';
import { renderWithClient } from '../utils/render';

const day = latestWorkday(cairoDateKey());

function recentFriday() {
  let cursor = parseISO(cairoDateKey());
  do {
    cursor = addDays(cursor, -1);
  } while (getDay(cursor) !== 5);
  return format(cursor, 'yyyy-MM-dd');
}

function renderModal(props: { initialDate?: string; initialType?: 'WRONG_TIME' } = {}) {
  const onClose = vi.fn();
  renderWithClient(
    <>
      <CorrectionModal open onClose={onClose} {...props} />
      <Toaster />
    </>,
  );
  return onClose;
}

function serveCreate(bodies: unknown[], status = 'PENDING') {
  return http.post('/api/attendance/corrections', async ({ request }) => {
    bodies.push(await request.json());
    return HttpResponse.json({ success: true, data: { status } }, { status: 201 });
  });
}

const setTime = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const setDay = (value: string) =>
  fireEvent.change(screen.getByLabelText('Day'), { target: { value } });

describe('CorrectionModal', () => {
  it('starts on the latest workday and asks only for the check-out of a forgotten clock out', () => {
    renderModal();

    expect(screen.getByLabelText('Day')).toHaveValue(day);
    expect(screen.getByLabelText('Left at')).toBeInTheDocument();
    expect(screen.queryByLabelText(/Arrived at/)).not.toBeInTheDocument();
  });

  it('asks for both times when the clock in was forgotten', async () => {
    const user = userEvent.setup();
    renderModal();

    await user.selectOptions(screen.getByLabelText('What happened?'), 'MISSING_CHECK_IN');

    expect(screen.getByLabelText('Arrived at')).toBeInTheDocument();
    expect(screen.getByLabelText('Left at')).toBeInTheDocument();
  });

  it('asks for the reason on an empty submit', async () => {
    const user = userEvent.setup();
    renderModal();

    await user.click(screen.getByRole('button', { name: 'Send request' }));

    expect(await screen.findByText('Please explain what happened')).toBeInTheDocument();
  });

  it('asks for the time the employee left', async () => {
    const user = userEvent.setup();
    renderModal();

    await user.type(screen.getByLabelText('Reason'), 'I forgot to clock out');
    await user.click(screen.getByRole('button', { name: 'Send request' }));

    expect(await screen.findByText('Enter the time you left')).toBeInTheDocument();
  });

  it('sends only what the kind of problem needs', async () => {
    const user = userEvent.setup();
    const bodies: unknown[] = [];
    server.use(serveCreate(bodies));
    const onClose = renderModal();

    setTime('Left at', '17:30');
    await user.type(screen.getByLabelText('Reason'), 'I forgot to clock out');
    await user.click(screen.getByRole('button', { name: 'Send request' }));

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(bodies).toEqual([
      { type: 'MISSING_CHECK_OUT', date: day, checkOut: '17:30', reason: 'I forgot to clock out' },
    ]);
    expect(await screen.findByText('Correction requested')).toBeInTheDocument();
  });

  it('adds the link when one is given', async () => {
    const user = userEvent.setup();
    const bodies: unknown[] = [];
    server.use(serveCreate(bodies));
    renderModal();

    setTime('Left at', '17:30');
    await user.type(screen.getByLabelText('Reason'), 'Left late');
    await user.type(
      screen.getByLabelText('Link that backs it up (optional)'),
      'https://example.com/t/1',
    );
    await user.click(screen.getByRole('button', { name: 'Send request' }));

    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0]).toMatchObject({ evidenceUrl: 'https://example.com/t/1' });
  });

  it('rejects a link that is not http or https', async () => {
    const user = userEvent.setup();
    renderModal();

    setTime('Left at', '17:30');
    await user.type(screen.getByLabelText('Reason'), 'Left late');
    await user.type(screen.getByLabelText('Link that backs it up (optional)'), 'javascript:alert(1)');
    await user.click(screen.getByRole('button', { name: 'Send request' }));

    expect(
      await screen.findByText('Enter a link that starts with http:// or https://'),
    ).toBeInTheDocument();
  });

  it('refuses a weekend and a day outside the last 14 days', async () => {
    const user = userEvent.setup();
    renderModal();
    setTime('Left at', '17:30');
    await user.type(screen.getByLabelText('Reason'), 'Left late');

    setDay(recentFriday());
    await user.click(screen.getByRole('button', { name: 'Send request' }));
    expect(await screen.findByText('That day is a weekend')).toBeInTheDocument();

    setDay('2020-01-05');
    await user.click(screen.getByRole('button', { name: 'Send request' }));
    expect(await screen.findByText('Pick a day from the last 14 days')).toBeInTheDocument();
    expect(screen.getByLabelText('Day')).toHaveAttribute('min', windowStart(cairoDateKey()));
  });

  it('wants a time to change for a wrong time', async () => {
    const user = userEvent.setup();
    renderModal();

    await user.selectOptions(screen.getByLabelText('What happened?'), 'WRONG_TIME');
    await user.type(screen.getByLabelText('Reason'), 'Clocked in late by mistake');
    await user.click(screen.getByRole('button', { name: 'Send request' }));

    expect(await screen.findByText('Enter the time you want to change')).toBeInTheDocument();
  });

  it('refuses a check-out that is not after the check-in', async () => {
    const user = userEvent.setup();
    renderModal();

    await user.selectOptions(screen.getByLabelText('What happened?'), 'MISSING_CHECK_IN');
    setTime('Arrived at', '17:00');
    setTime('Left at', '09:00');
    await user.type(screen.getByLabelText('Reason'), 'Forgot both');
    await user.click(screen.getByRole('button', { name: 'Send request' }));

    expect(await screen.findByText('The check-out must be after the check-in')).toBeInTheDocument();
  });

  it('tells who reviews the request', async () => {
    server.use(
      http.get('/api/leave/approvers', () =>
        HttpResponse.json({
          data: [
            { name: 'Mona Hassan', position: 'Lead' },
            { name: 'Dalia Nasser', position: 'Head' },
          ],
          needsAdmin: false,
        }),
      ),
    );
    renderModal();

    expect(await screen.findByText('Mona Hassan will review this request.')).toBeInTheDocument();
  });

  it('says an administrator will review the correction when nobody sits above the employee', async () => {
    const user = userEvent.setup();
    server.use(serveCreate([], 'PENDING'));
    renderModal();

    expect(
      await screen.findByText('You have no manager, so an administrator will review this request.'),
    ).toBeInTheDocument();
    setTime('Left at', '17:30');
    await user.type(screen.getByLabelText('Reason'), 'Left late');
    await user.click(screen.getByRole('button', { name: 'Send request' }));

    expect(
      await screen.findByText('Correction requested', undefined, {
        timeout: 5000,
      }),
    ).toBeInTheDocument();
  });

  it('keeps the dialog open and shows the server message when it refuses', async () => {
    const user = userEvent.setup();
    server.use(
      http.post('/api/attendance/corrections', () =>
        HttpResponse.json(
          { error: 'There is already a pending correction for this day' },
          { status: 409 },
        ),
      ),
    );
    const onClose = renderModal();

    setTime('Left at', '17:30');
    await user.type(screen.getByLabelText('Reason'), 'Left late');
    await user.click(screen.getByRole('button', { name: 'Send request' }));

    expect(
      await screen.findByText('There is already a pending correction for this day'),
    ).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('opens with the day and the kind of problem that the row suggested', () => {
    renderModal({ initialDate: day, initialType: 'WRONG_TIME' });

    expect(screen.getByLabelText('What happened?')).toHaveValue('WRONG_TIME');
    expect(screen.getByLabelText('Day')).toHaveValue(day);
    expect(screen.getByLabelText('Arrived at (optional)')).toBeInTheDocument();
  });
});
