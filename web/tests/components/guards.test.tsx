import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import AdminOnly from '@/components/AdminOnly';
import AppShell from '@/components/AppShell';
import OwnerOnly from '@/components/OwnerOnly';
import { router } from '../mocks/navigation';
import {
  admin,
  adminWithoutOwnership,
  employee,
  profile,
  signedIn,
  signedOut,
} from '../msw/handlers';
import { server } from '../msw/server';
import { renderWithClient } from '../utils/render';

describe('AppShell', () => {
  it('sends anonymous visitors to the login page and hides the content', async () => {
    server.use(...signedOut);
    renderWithClient(
      <AppShell>
        <p>Secret page</p>
      </AppShell>,
    );

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/en/login'));
    expect(screen.queryByText('Secret page')).not.toBeInTheDocument();
  });

  it('renders the page with the sidebar for a signed-in user', async () => {
    server.use(
      signedIn(employee),
      profile({ firstName: 'Sara', lastName: 'Ali', email: employee.email }),
    );
    renderWithClient(
      <AppShell>
        <p>Secret page</p>
      </AppShell>,
    );

    expect(await screen.findByText('Secret page')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Attendance' }).length).toBeGreaterThan(0);
    expect(router.replace).not.toHaveBeenCalled();
  });
});

describe('AdminOnly', () => {
  it('redirects employees to the dashboard', async () => {
    server.use(signedIn(employee));
    renderWithClient(
      <AdminOnly>
        <p>Admins only</p>
      </AdminOnly>,
    );

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/en/dashboard'));
    expect(screen.queryByText('Admins only')).not.toBeInTheDocument();
  });

  it('shows the content to admins', async () => {
    server.use(signedIn(admin));
    renderWithClient(
      <AdminOnly>
        <p>Admins only</p>
      </AdminOnly>,
    );

    expect(await screen.findByText('Admins only')).toBeInTheDocument();
    expect(router.replace).not.toHaveBeenCalled();
  });
});

describe('OwnerOnly', () => {
  it('shows the content to the owner admin', async () => {
    server.use(signedIn(admin));
    renderWithClient(
      <OwnerOnly>
        <p>Owner only</p>
      </OwnerOnly>,
    );

    expect(await screen.findByText('Owner only')).toBeInTheDocument();
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('sends another admin back to the dashboard even with every permission', async () => {
    server.use(signedIn(adminWithoutOwnership));
    renderWithClient(
      <OwnerOnly>
        <p>Owner only</p>
      </OwnerOnly>,
    );

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/en/dashboard'));
    expect(screen.queryByText('Owner only')).not.toBeInTheDocument();
  });

  it('sends employees back to the dashboard', async () => {
    server.use(signedIn(employee));
    renderWithClient(
      <OwnerOnly>
        <p>Owner only</p>
      </OwnerOnly>,
    );

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/en/dashboard'));
    expect(screen.queryByText('Owner only')).not.toBeInTheDocument();
  });
});