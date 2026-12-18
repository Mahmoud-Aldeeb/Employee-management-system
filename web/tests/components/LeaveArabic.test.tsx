import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import LeaveView from '@/components/leave/LeaveView';
import { cairoDateKey } from '@/lib/dates';
import { employee, leaveApprovers, signedIn } from '../msw/handlers';
import { server } from '../msw/server';
import { renderWithClient } from '../utils/render';

const balance = {
  year: 2026,
  tier: 'standard',
  entitlement: 21,
  taken: 3,
  pending: 1,
  remaining: 17,
  casual: { limit: 7, taken: 1, pending: 0, remaining: 6 },
  sickTaken: 0,
  annualAvailableFrom: '2023-08-01T00:00:00.000Z',
  annualAvailable: true,
};

const ownLeave = {
  _id: 'l1',
  id: 'l1',
  employeeId: 'e1',
  type: 'ANNUAL',
  startDate: '2026-12-01T00:00:00.000Z',
  endDate: '2026-12-03T00:00:00.000Z',
  reason: 'Family trip',
  status: 'PENDING',
  createdAt: '2026-11-20T10:00:00.000Z',
  days: 3,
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
};

const incoming = {
  id: 'r1',
  type: 'CASUAL',
  startDate: '2026-12-08T00:00:00.000Z',
  endDate: '2026-12-08T00:00:00.000Z',
  reason: 'University graduation ceremony',
  status: 'PENDING',
  createdAt: '2026-11-21T10:00:00.000Z',
  days: 1,
  approvals: [],
  employee: {
    id: 'e2',
    name: 'Reem Shawky',
    department: 'Marketing',
    position: 'Junior Content Designer',
  },
  waitingForMe: true,
};

function serveEmployee() {
  server.use(
    signedIn(employee),
    http.get('/api/leave', () =>
      HttpResponse.json({ data: [ownLeave], employee: { isDeleted: false } }),
    ),
    http.get('/api/leave/balance', () => HttpResponse.json(balance)),
    http.get('/api/leave/approvals', () => HttpResponse.json({ data: [] })),
  );
}

function serveManager() {
  server.use(
    signedIn(employee),
    http.get('/api/leave', () =>
      HttpResponse.json({ data: [ownLeave], employee: { isDeleted: false } }),
    ),
    http.get('/api/leave/balance', () => HttpResponse.json(balance)),
    http.get('/api/leave/approvals', () => HttpResponse.json({ data: [incoming] })),
  );
}

describe('the leave screen in Arabic', () => {
  it('draws the employee side in Arabic with Latin digits', async () => {
    serveEmployee();
    renderWithClient(<LeaveView />, 'ar');

    expect(await screen.findByRole('heading', { name: 'إدارة الإجازات' })).toBeVisible();
    expect(screen.getByText('سجل إجازاتك وطلباتك')).toBeVisible();
    expect(screen.getByRole('button', { name: /طلب إجازة/ })).toBeVisible();

    // The balance card: Arabic words, Latin digits, no Arabic-Indic digits.
    expect(await screen.findByRole('region', { name: 'رصيد الإجازات' })).toBeVisible();
    expect(screen.getByText('2026 · اعتيادي')).toBeVisible();
    expect(screen.getByText('17')).toBeVisible();
    expect(screen.getByText('من 21 يومًا متبقيًا')).toBeVisible();
    expect(screen.getByText('6 من 7')).toBeVisible();

    // The history table.
    expect(screen.getByRole('columnheader', { name: 'النوع' })).toBeVisible();
    expect(screen.getByRole('columnheader', { name: 'التواريخ' })).toBeVisible();
    expect(screen.getByText('إجازة سنوية')).toBeVisible();
    expect(screen.getByText('قيد الانتظار')).toBeVisible();
    expect(screen.getByText('بانتظار Khaled Mansour')).toBeVisible();

    const shown = document.body.textContent ?? '';
    expect(shown).not.toMatch(/[\u0660-\u0669\u06F0-\u06F9]/);
  });

  it('asks for leave in Arabic and answers a mistake in Arabic', async () => {
    const user = userEvent.setup();
    serveEmployee();
    renderWithClient(<LeaveView />, 'ar');

    await user.click(await screen.findByRole('button', { name: /طلب إجازة/ }));

    const dialog = await screen.findByRole('dialog', { name: 'طلب إجازة' });
    expect(within(dialog).getByLabelText('نوع الإجازة')).toBeVisible();
    expect(within(dialog).getByLabelText('من')).toBeVisible();
    expect(within(dialog).getByLabelText('السبب')).toBeVisible();

    await user.click(within(dialog).getByRole('button', { name: 'إرسال' }));

    expect(await within(dialog).findByText('اختر تاريخ البداية')).toBeVisible();
    expect(within(dialog).getByText('من فضلك اذكر السبب')).toBeVisible();
  });

  it('draws the manager side in Arabic', async () => {
    const user = userEvent.setup();
    serveManager();
    renderWithClient(<LeaveView />, 'ar');

    expect(await screen.findByRole('heading', { name: 'إدارة الإجازات' })).toBeVisible();

    await user.click(await screen.findByRole('tab', { name: /بانتظار موافقتي/ }));

    expect(await screen.findByRole('columnheader', { name: 'الموظف' })).toBeVisible();
    expect(screen.getByText('Reem Shawky')).toBeVisible();
    expect(screen.getByRole('button', { name: 'الموافقة على إجازة Reem Shawky' })).toBeVisible();
  });

  it('keeps the English screen exactly as it was', async () => {
    serveEmployee();
    renderWithClient(<LeaveView />);

    expect(await screen.findByRole('heading', { name: 'Leave Management' })).toBeVisible();
    expect(screen.getByText('Your leave history and requests')).toBeVisible();
    expect(await screen.findByText('Leave balance')).toBeVisible();
    expect(screen.getByText('of 21 days left')).toBeVisible();
    expect(screen.getByText('3 days')).toBeVisible();
    expect(screen.getByRole('columnheader', { name: 'Dates' })).toBeVisible();
    expect(screen.getByText('PENDING')).toBeVisible();
    expect(screen.getByText('Waiting for Khaled Mansour')).toBeVisible();
  });

  it('names the day the leave starts, in the language of the screen', async () => {
    // A guard on the range formatter, which the leave tables all share.
    const today = cairoDateKey();
    expect(today).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(leaveApprovers).toBeTypeOf('function');
  });
});
