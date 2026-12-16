import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { Toaster } from 'react-hot-toast';
import { describe, expect, it } from 'vitest';
import AdminAccessSection from '@/components/settings/AdminAccessSection';
import type { AdminAccount } from '@/types';
import { server } from '../msw/server';
import { renderWithClient } from '../utils/render';

const owner: AdminAccount = {
  id: 'a1',
  email: 'owner@test.local',
  isOwnerAdmin: true,
  permissions: ['VIEW_SALARIES', 'RUN_PAYROLL', 'EDIT_SETTINGS'],
  employee: null,
};

const second: AdminAccount = {
  id: 'a2',
  email: 'hany@test.local',
  isOwnerAdmin: false,
  permissions: ['RUN_PAYROLL'],
  employee: { id: 'e1', name: 'Hany Adel', position: 'Accountant' },
};

function adminList(rows: AdminAccount[]) {
  return http.get('/api/admin-access/admins', () =>
    HttpResponse.json({ data: rows }),
  );
}

function renderSection() {
  return renderWithClient(
    <>
      <AdminAccessSection />
      <Toaster />
    </>,
  );
}

describe('AdminAccessSection', () => {
  it('offers to remove admin access only for accounts that are not the owner', async () => {
    server.use(adminList([owner, second]));
    renderSection();

    expect(await screen.findByText('hany@test.local')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Remove admin access for hany@test.local' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', {
        name: 'Remove admin access for owner@test.local',
      }),
    ).not.toBeInTheDocument();
  });

  it('asks first and says the account is kept, not deleted', async () => {
    const user = userEvent.setup();
    let deleted = false;
    server.use(
      adminList([owner, second]),
      http.delete('/api/admin-access/admins/:id', () => {
        deleted = true;
        return HttpResponse.json({ success: true });
      }),
    );
    renderSection();

    await screen.findByText('hany@test.local');
    await user.click(
      screen.getByRole('button', { name: 'Remove admin access for hany@test.local' }),
    );

    const dialog = await screen.findByRole('dialog', {
      name: 'Remove admin access?',
    });
    expect(
      within(dialog).getByText(/becomes a normal employee account/),
    ).toBeInTheDocument();
    expect(within(dialog).getByText(/The account is kept/)).toBeInTheDocument();
    expect(
      within(dialog).getByText(/same password, the same employee record/),
    ).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Keep admin access' }));

    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: 'Remove admin access?' }),
      ).not.toBeInTheDocument(),
    );
    expect(deleted).toBe(false);
    expect(screen.getByText('hany@test.local')).toBeInTheDocument();
  });

  it('removes the access, keeps the account and drops the row', async () => {
    const user = userEvent.setup();
    let rows = [owner, second];
    let deletedId = '';
    server.use(
      http.get('/api/admin-access/admins', () => HttpResponse.json({ data: rows })),
      http.delete('/api/admin-access/admins/:id', ({ params }) => {
        deletedId = String(params.id);
        rows = rows.filter((row) => row.id !== deletedId);
        return HttpResponse.json({ success: true });
      }),
    );
    renderSection();

    await screen.findByText('hany@test.local');
    await user.click(
      screen.getByRole('button', { name: 'Remove admin access for hany@test.local' }),
    );

    const dialog = await screen.findByRole('dialog', {
      name: 'Remove admin access?',
    });
    await user.click(within(dialog).getByRole('button', { name: 'Remove admin access' }));

    await waitFor(() => expect(deletedId).toBe('a2'));
    expect(
      await screen.findByText('hany@test.local is now a normal employee account'),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByText('hany@test.local')).not.toBeInTheDocument(),
    );
    expect(screen.getByText('owner@test.local')).toBeInTheDocument();
  });

  it('shows what the server refuses and keeps the row', async () => {
    const user = userEvent.setup();
    server.use(
      adminList([owner, second]),
      http.delete('/api/admin-access/admins/:id', () =>
        HttpResponse.json(
          { error: 'This is the last admin account, so its admin access cannot be removed.' },
          { status: 400 },
        ),
      ),
    );
    renderSection();

    await screen.findByText('hany@test.local');
    await user.click(
      screen.getByRole('button', { name: 'Remove admin access for hany@test.local' }),
    );

    const dialog = await screen.findByRole('dialog', {
      name: 'Remove admin access?',
    });
    await user.click(within(dialog).getByRole('button', { name: 'Remove admin access' }));

    expect(
      await screen.findByText(
        'This is the last admin account, so its admin access cannot be removed.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByText('hany@test.local')).toBeInTheDocument();
  });
});
