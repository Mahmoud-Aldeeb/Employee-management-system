import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import SettingsView from '@/components/settings/SettingsView';
import { SESSION_KEY } from '@/hooks/use-auth';
import { admin, employee, profile, signedIn } from '../msw/handlers';
import { server } from '../msw/server';
import { renderWithClient } from '../utils/render';

const person = { firstName: 'Ada', lastName: 'Lovelace', email: 'ada@test.local' };

describe('SettingsView', () => {
  it('lets admins manage the work locations', async () => {
    const user = userEvent.setup();
    server.use(signedIn(admin), profile(person), http.get('/api/workplaces', () => HttpResponse.json([])));
    renderWithClient(<SettingsView />);

    await user.click(await screen.findByRole('button', { name: 'Work locations' }));

    expect(await screen.findByRole('heading', { name: 'Work locations' })).toBeInTheDocument();
  });

  it('opens on one section at a time, and on the first one the account has', async () => {
    server.use(signedIn(admin), profile(person));
    renderWithClient(<SettingsView />);

    // An admin account has no employee record, so it has no public profile.
    expect(await screen.findByLabelText('Current Password')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Public Profile' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Company settings' })).not.toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Settings sections' })).toBeInTheDocument();
  });

  it('opens an employee on their public profile', async () => {
    server.use(signedIn(employee), profile({ ...person, _id: 'e1' }));
    renderWithClient(<SettingsView />);

    expect(await screen.findByRole('heading', { name: 'Public Profile' })).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Settings sections' })).toBeInTheDocument();
  });

  it('keeps the work locations away from employees', async () => {
    server.use(signedIn(employee), profile(person));
    const { client } = renderWithClient(<SettingsView />);

    await screen.findByRole('heading', { name: 'Settings' });
    await waitFor(() => expect(client.getQueryState(SESSION_KEY)?.status).toBe('success'));

    expect(screen.queryByRole('heading', { name: 'Work locations' })).not.toBeInTheDocument();
  });
});