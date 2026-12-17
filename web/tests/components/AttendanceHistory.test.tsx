import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import AttendanceHistory from '@/components/attendance/AttendanceHistory';
import type { AttendanceRecord } from '@/types';
import { renderWithLocale as render } from '../utils/render';

const base: AttendanceRecord = {
  _id: 'a1',
  employeeId: 'e1',
  date: '2026-11-16T00:00:00.000Z',
  checkIn: '2026-11-16T06:30:00.000Z',
  checkOut: '2026-11-16T14:30:00.000Z',
  status: 'PRESENT',
  workingHours: 8,
  dayType: 'Full Day',
};

describe('AttendanceHistory location column', () => {
  it('shows where the employee clocked in and out', () => {
    render(
      <AttendanceHistory
        history={[
          {
            ...base,
            checkInLocation: { status: 'INSIDE', workplaceName: 'Main Office', distanceMeters: 96, accuracyMeters: 10 },
            checkOutLocation: { status: 'OUTSIDE', workplaceName: 'Main Office', distanceMeters: 1100, accuracyMeters: 10 },
          },
        ]}
      />,
    );

    expect(screen.getByText('In: Main Office · 96 m')).toBeInTheDocument();
    expect(screen.getByText('Out: Away from Main Office · 1.1 km')).toBeInTheDocument();
  });

  it('shows a dash when no location was recorded', () => {
    render(<AttendanceHistory history={[{ ...base, checkInLocation: null, checkOutLocation: null }]} />);

    expect(screen.queryByText(/^In:/)).not.toBeInTheDocument();
    expect(screen.getAllByText('-').length).toBeGreaterThan(0);
  });
});

describe('AttendanceHistory location flags', () => {
  it('marks a reading that cannot be true and says why', () => {
    render(<AttendanceHistory history={[{ ...base, locationFlag: 'IMPOSSIBLE_JUMP' }]} />);

    const marker = screen.getByText('Location flagged');
    expect(marker).toHaveAttribute('title', 'The reading would need impossible travel from the previous one');
  });

  it('shows no marker for a plausible reading', () => {
    render(<AttendanceHistory history={[base]} />);

    expect(screen.queryByText('Location flagged')).not.toBeInTheDocument();
  });
});

describe('AttendanceHistory corrections', () => {
  it('marks days that the system closed or a manager corrected', () => {
    render(
      <AttendanceHistory
        history={[
          { ...base, _id: 'a1', autoClosed: true },
          { ...base, _id: 'a2', date: '2026-11-17T00:00:00.000Z', corrected: true },
        ]}
      />,
    );

    expect(screen.getByText('Auto-closed')).toBeInTheDocument();
    expect(screen.getByText('Corrected')).toBeInTheDocument();
  });

  it('offers a correction for the days it is told about', async () => {
    const user = userEvent.setup();
    const onCorrect = vi.fn();
    render(
      <AttendanceHistory
        history={[
          base,
          { ...base, _id: 'a2', date: '2026-11-17T00:00:00.000Z' },
        ]}
        correctable={new Set(['2026-11-16'])}
        onCorrect={onCorrect}
      />,
    );

    expect(screen.getAllByRole('button', { name: /Request a correction/ })).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: 'Request a correction for Nov 16, 2026' }));

    expect(onCorrect).toHaveBeenCalledWith(expect.objectContaining({ _id: 'a1' }));
  });

  it('shows no correction button when the page does not allow corrections', () => {
    render(<AttendanceHistory history={[base]} />);

    expect(screen.queryByRole('button', { name: /Request a correction/ })).not.toBeInTheDocument();
  });
});
