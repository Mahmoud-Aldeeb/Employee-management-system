import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { Toaster } from 'react-hot-toast';
import { describe, expect, it, vi } from 'vitest';
import HolidaysSection from '@/components/settings/HolidaysSection';
import { holidays } from '../msw/handlers';
import { server } from '../msw/server';
import { renderWithClient } from '../utils/render';

const christmas = {
  id: 'h1',
  name: 'Coptic Christmas',
  date: '2027-01-07',
  repeatsYearly: true,
};

const offsite = {
  id: 'h2',
  name: 'Company offsite',
  date: '2026-12-09',
  repeatsYearly: false,
};

function renderSection() {
  return renderWithClient(
    <>
      <HolidaysSection />
      <Toaster />
    </>,
  );
}

describe('HolidaysSection', () => {
  it('shows the saved holidays', async () => {
    server.use(holidays([christmas, offsite]));
    renderSection();

    expect(await screen.findByText('Coptic Christmas')).toBeInTheDocument();
    expect(screen.getByText('Company offsite')).toBeInTheDocument();
    expect(screen.getByText('Every year')).toBeInTheDocument();
    expect(screen.getByText('Thu, 7 Jan 2027')).toBeInTheDocument();
  });

  it('says so when there are no holidays yet', async () => {
    server.use(holidays());
    renderSection();

    expect(await screen.findByText('No public holidays yet.')).toBeInTheDocument();
  });

  it('adds a holiday that repeats every year', async () => {
    const user = userEvent.setup();
    let sent: unknown = null;
    server.use(
      holidays(),
      http.post('/api/holidays', async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({ success: true, data: { id: 'h3', ...(sent as object) } });
      }),
    );
    renderSection();

    await screen.findByText('No public holidays yet.');
    await user.type(screen.getByLabelText('Holiday name'), '  Labour Day ');
    await user.type(screen.getByLabelText('Date'), '2027-05-01');
    await user.click(screen.getByRole('checkbox', { name: 'Repeats every year' }));
    await user.click(screen.getByRole('button', { name: 'Add holiday' }));

    await waitFor(() =>
      expect(sent).toEqual({
        name: 'Labour Day',
        date: '2027-05-01',
        repeatsYearly: true,
      }),
    );
    expect(await screen.findByText('Holiday added')).toBeInTheDocument();
  });

  it('refuses a holiday with no name', async () => {
    const user = userEvent.setup();
    let sent = false;
    server.use(
      holidays(),
      http.post('/api/holidays', () => {
        sent = true;
        return HttpResponse.json({ success: true, data: {} });
      }),
    );
    renderSection();

    await screen.findByText('No public holidays yet.');
    await user.type(screen.getByLabelText('Date'), '2027-05-01');
    await user.click(screen.getByRole('button', { name: 'Add holiday' }));

    expect(await screen.findByText('Enter the holiday name')).toBeInTheDocument();
    expect(sent).toBe(false);
  });

  it('shows what the server refuses', async () => {
    const user = userEvent.setup();
    server.use(
      holidays([christmas]),
      http.post('/api/holidays', () =>
        HttpResponse.json(
          { error: '"Coptic Christmas" is already a holiday on that day' },
          { status: 400 },
        ),
      ),
    );
    renderSection();

    await screen.findByText('Coptic Christmas');
    await user.type(screen.getByLabelText('Holiday name'), 'Another Christmas');
    await user.type(screen.getByLabelText('Date'), '2028-01-07');
    await user.click(screen.getByRole('button', { name: 'Add holiday' }));

    expect(
      await screen.findByText('"Coptic Christmas" is already a holiday on that day'),
    ).toBeInTheDocument();
  });

  it('edits a holiday', async () => {
    const user = userEvent.setup();
    let sent: unknown = null;
    server.use(
      holidays([offsite]),
      http.put('/api/holidays/h2', async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({ success: true, data: { id: 'h2', ...(sent as object) } });
      }),
    );
    renderSection();

    await screen.findByText('Company offsite');
    await user.click(screen.getByRole('button', { name: 'Edit Company offsite' }));

    const name = screen.getByLabelText('Holiday name');
    expect(name).toHaveValue('Company offsite');
    await user.clear(name);
    await user.type(name, 'Company retreat');
    await user.click(screen.getByRole('button', { name: 'Save holiday' }));

    await waitFor(() =>
      expect(sent).toEqual({
        name: 'Company retreat',
        date: '2026-12-09',
        repeatsYearly: false,
      }),
    );
  });

  it('removes a holiday only after confirmation', async () => {
    const user = userEvent.setup();
    const remove = vi.fn();
    server.use(
      holidays([offsite]),
      http.delete('/api/holidays/h2', () => {
        remove();
        return HttpResponse.json({ success: true });
      }),
    );
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);

    renderSection();

    await screen.findByText('Company offsite');
    await user.click(screen.getByRole('button', { name: 'Remove Company offsite' }));
    expect(remove).not.toHaveBeenCalled();

    confirm.mockReturnValue(true);
    await user.click(screen.getByRole('button', { name: 'Remove Company offsite' }));
    await waitFor(() => expect(remove).toHaveBeenCalledTimes(1));

    confirm.mockRestore();
  });
});
