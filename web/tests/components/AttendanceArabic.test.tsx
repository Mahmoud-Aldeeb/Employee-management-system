import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import AttendanceView from '@/components/attendance/AttendanceView';
import { latestWorkday } from '@/lib/corrections';
import { cairoDateKey, dayFromKey } from '@/lib/dates';
import { formatDayLabel } from '@/lib/i18n/format';
import type { AttendanceRecord } from '@/types';
import { attendancePolicy, correctionApprovals, myCorrections } from '../msw/handlers';
import { server } from '../msw/server';
import { renderWithClient } from '../utils/render';

const recent = latestWorkday(cairoDateKey());

const record: AttendanceRecord = {
  _id: 'a1',
  employeeId: 'e1',
  date: `${recent}T00:00:00.000Z`,
  checkIn: `${recent}T07:00:00.000Z`,
  checkOut: `${recent}T15:00:00.000Z`,
  status: 'PRESENT',
  workingHours: 8,
  dayType: 'Full Day',
};

const policy = attendancePolicy({
  locationRequired: true,
  workplaces: [{ name: 'Main Office', radiusMeters: 150 }],
});

function serve(records: AttendanceRecord[] = [record]) {
  server.use(
    http.get('/api/attendance', () =>
      HttpResponse.json({ data: records, employee: { isDeleted: false } }),
    ),
    myCorrections([]),
    correctionApprovals([]),
    policy,
  );
}

describe('the attendance screen in Arabic', () => {
  it('draws the whole screen in Arabic', async () => {
    serve();
    renderWithClient(<AttendanceView />, 'ar');

    expect(await screen.findByRole('heading', { name: 'الحضور' })).toBeVisible();
    expect(screen.getByText('تابع ساعات عملك وتسجيلات الحضور اليومية')).toBeVisible();
    expect(screen.getByRole('button', { name: 'طلب تصحيح' })).toBeVisible();
    expect(screen.getByRole('button', { name: /تصدير CSV/ })).toBeVisible();
    expect(screen.getByRole('tab', { name: 'الحضور' })).toBeVisible();
    expect(screen.getByRole('tab', { name: /تصحيحاتي/ })).toBeVisible();
    expect(screen.getByRole('tablist', { name: 'أقسام الحضور' })).toBeVisible();

    // The status card, its button and the location hint.
    expect(screen.getByText('لم تسجّل حضورك اليوم')).toBeVisible();
    expect(screen.getByRole('button', { name: 'تسجيل الحضور' })).toBeVisible();
    expect(await screen.findByText(/سجّل الحضور من Main Office/)).toBeVisible();

    // The numbers and the history table.
    expect(screen.getByText('أيام الحضور')).toBeVisible();
    expect(screen.getByRole('columnheader', { name: 'التاريخ' })).toBeVisible();
    expect(screen.getByRole('columnheader', { name: 'ساعات العمل' })).toBeVisible();
    expect(screen.getByText(formatDayLabel('ar', dayFromKey(record.date)))).toBeVisible();
    expect(screen.getByText('حاضر')).toBeVisible();
  });

  it('leaves nothing of the English screen behind', async () => {
    serve();
    renderWithClient(<AttendanceView />, 'ar');

    await screen.findByRole('heading', { name: 'الحضور' });

    for (const english of [
      'Track your work hours and daily check-ins',
      'Request correction',
      'Recent Activity',
      'Days Present',
      'Clock In',
      "You haven't checked in today",
    ]) {
      expect(screen.queryByText(english), english).not.toBeInTheDocument();
    }
    expect(screen.queryByRole('button', { name: 'Clock In' })).not.toBeInTheDocument();
  });

  it('asks for a correction in Arabic and answers a mistake in Arabic', async () => {
    const user = userEvent.setup();
    serve();
    renderWithClient(<AttendanceView />, 'ar');

    await user.click(await screen.findByRole('button', { name: 'طلب تصحيح' }));

    const dialog = await screen.findByRole('dialog', { name: 'طلب تصحيح' });
    expect(within(dialog).getByText('يراجع مديرك الطلب قبل تعديل سجل الحضور')).toBeVisible();
    expect(within(dialog).getByLabelText('اليوم')).toBeVisible();
    expect(within(dialog).getByLabelText('ما الذي حدث؟')).toBeVisible();
    expect(within(dialog).getByLabelText('السبب')).toBeVisible();
    expect(within(dialog).getByText('الأوقات بتوقيت القاهرة.')).toBeVisible();

    await user.click(within(dialog).getByRole('button', { name: 'إرسال الطلب' }));

    expect(await within(dialog).findByText('من فضلك اشرح ما الذي حدث')).toBeVisible();
  });

  it('draws the calendar view in Arabic', async () => {
    const user = userEvent.setup();
    serve();
    renderWithClient(<AttendanceView />, 'ar');

    await user.click(await screen.findByRole('button', { name: /تقويم/ }));

    expect(screen.getByRole('heading', { name: 'تقويم الحضور' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'الشهر السابق' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'الشهر التالي' })).toBeVisible();
  });
});
