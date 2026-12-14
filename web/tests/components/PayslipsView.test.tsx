import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import PayslipsView from '@/components/payslips/PayslipsView';
import type { DirectoryEntry, Payslip } from '@/types';
import { observedCount, scrollToEnd } from '../mocks/intersection';
import { admin, employee, employeeDirectory, signedIn } from '../msw/handlers';
import { server } from '../msw/server';
import { renderWithClient } from '../utils/render';

const exportToCSV = vi.hoisted(() => vi.fn(() => true));
vi.mock('@/lib/export-csv', () => ({ exportToCSV }));

const saveBlob = vi.hoisted(() => vi.fn());
vi.mock('@/lib/download', () => ({ saveBlob }));

const payslip = (month: number, firstName = 'Sara'): Payslip => ({
  _id: `p${month}`,
  id: `p${month}`,
  employeeId: 'e1',
  month,
  year: 2026,
  basicSalary: 5000,
  allowances: 500,
  deductions: 200,
  netSalary: 5300,
  employee: { firstName, lastName: 'Ali' } as Payslip['employee'],
  createdAt: '2026-11-01T08:00:00.000Z',
});

type Respond = (params: URLSearchParams) => {
  data: Payslip[];
  nextCursor: string | null;
  total?: number;
};

const inPages: Respond = (params) =>
  params.get('cursor') === 'c2'
    ? { data: [payslip(9)], nextCursor: null }
    : { data: [payslip(11), payslip(10)], nextCursor: 'c2', total: 3 };

function serveList(respond: Respond, seen: URLSearchParams[] = []) {
  return http.get('/api/payslips', ({ request }) => {
    const params = new URL(request.url).searchParams;
    seen.push(params);
    return HttpResponse.json(respond(params));
  });
}

async function scrollDown() {
  await waitFor(() => expect(observedCount()).toBeGreaterThan(0));
  act(() => scrollToEnd());
}

describe('PayslipsView', () => {
  it('loads the next payslips when the end of the list is reached', async () => {
    const seen: URLSearchParams[] = [];
    server.use(signedIn(admin), serveList(inPages, seen));
    renderWithClient(<PayslipsView />);

    expect(await screen.findByText('November 2026')).toBeInTheDocument();
    expect(screen.queryByText('September 2026')).not.toBeInTheDocument();

    await scrollDown();

    expect(await screen.findByText('September 2026')).toBeInTheDocument();
    expect(screen.getByText('November 2026')).toBeInTheDocument();
    expect(seen.at(-1)?.get('cursor')).toBe('c2');
  });

  it('lets an admin search by employee name on the server', async () => {
    const user = userEvent.setup();
    const seen: URLSearchParams[] = [];
    server.use(
      signedIn(admin),
      serveList(
        (params) =>
          params.get('search') === 'mona'
            ? { data: [payslip(8, 'Mona')], nextCursor: null, total: 1 }
            : inPages(params),
        seen,
      ),
    );
    renderWithClient(<PayslipsView />);
    await screen.findByText('November 2026');

    await user.type(screen.getByLabelText('Search payslips'), 'mona');

    expect(await screen.findByText('August 2026')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText('November 2026')).not.toBeInTheDocument());
    expect(seen.at(-1)?.get('search')).toBe('mona');
    expect(seen.at(-1)?.has('cursor')).toBe(false);
  });

  it('gives employees their own payslips without a search box', async () => {
    server.use(signedIn(employee), serveList(inPages));
    renderWithClient(<PayslipsView />);

    expect(await screen.findByText('November 2026')).toBeInTheDocument();
    expect(screen.queryByLabelText('Search payslips')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Generate Payslip/ })).not.toBeInTheDocument();
  });

  it('offers the payroll run to an admin and not to an employee', async () => {
    server.use(signedIn(admin), serveList(inPages));
    const { unmount } = renderWithClient(<PayslipsView />);
    expect(
      await screen.findByRole('button', { name: /Run payroll/ }),
    ).toBeInTheDocument();
    unmount();

    server.use(signedIn(employee));
    renderWithClient(<PayslipsView />);
    expect(await screen.findByText('November 2026')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Run payroll/ }),
    ).not.toBeInTheDocument();
  });

  it('exports every page', async () => {
    const user = userEvent.setup();
    server.use(signedIn(admin), serveList(inPages));
    renderWithClient(<PayslipsView />);
    await screen.findByText('November 2026');

    await user.click(screen.getByRole('button', { name: /Export CSV/ }));

    await waitFor(() => expect(exportToCSV).toHaveBeenCalledTimes(1));
    const rows = (exportToCSV.mock.calls[0] as unknown as [Payslip[]])[0];
    expect(rows.map((row) => row.month)).toEqual([11, 10, 9]);
  });

  it('downloads the list as an Excel sheet from the server', async () => {
    const user = userEvent.setup();
    const asked: URLSearchParams[] = [];
    server.use(
      signedIn(admin),
      serveList(inPages),
      http.get('/api/payslips/export', ({ request }) => {
        asked.push(new URL(request.url).searchParams);
        return HttpResponse.json(new Blob(['sheet']), {
          headers: {
            'Content-Type':
              'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          },
        });
      }),
    );
    renderWithClient(<PayslipsView />);
    await screen.findByText('November 2026');

    await user.click(screen.getByRole('button', { name: /Export Excel/ }));

    await waitFor(() => expect(saveBlob).toHaveBeenCalledTimes(1));
    expect(saveBlob.mock.calls[0][1]).toMatch(
      /^payslips-\d{4}-\d{2}-\d{2}\.xlsx$/,
    );
    expect(asked[0].has('search')).toBe(false);
    expect(exportToCSV).not.toHaveBeenCalled();
  });

  it('exports the search the list was filtered by', async () => {
    const user = userEvent.setup();
    const asked: URLSearchParams[] = [];
    server.use(
      signedIn(admin),
      serveList((params) =>
        params.get('search') === 'mona'
          ? { data: [payslip(8, 'Mona')], nextCursor: null, total: 1 }
          : inPages(params),
      ),
      http.get('/api/payslips/export', ({ request }) => {
        asked.push(new URL(request.url).searchParams);
        return HttpResponse.json(new Blob(['sheet']));
      }),
    );
    renderWithClient(<PayslipsView />);
    await screen.findByText('November 2026');

    await user.type(screen.getByLabelText('Search payslips'), 'mona');
    await screen.findByText('August 2026');
    await user.click(screen.getByRole('button', { name: /Export Excel/ }));

    await waitFor(() => expect(saveBlob).toHaveBeenCalledTimes(1));
    expect(asked[0].get('search')).toBe('mona');
  });

  it('offers the directory in the generate dialog, without deleted employees', async () => {
    const user = userEvent.setup();
    const entry = (id: string, firstName: string, isDeleted: boolean): DirectoryEntry => ({
      id,
      firstName,
      lastName: 'Ali',
      position: 'Designer',
      department: null,
      managerId: null,
      employmentStatus: 'ACTIVE',
      isDeleted,
      role: 'EMPLOYEE',
    });
    server.use(
      signedIn(admin),
      serveList(inPages),
      employeeDirectory([entry('e1', 'Sara', false), entry('e2', 'Gone', true)]),
    );
    renderWithClient(<PayslipsView />);
    await screen.findByText('November 2026');

    await user.click(screen.getByRole('button', { name: /Generate Payslip/ }));

    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByRole('option', { name: 'Sara Ali (Designer)' })).toBeInTheDocument();
    expect(within(dialog).queryByRole('option', { name: /Gone Ali/ })).not.toBeInTheDocument();
  });
});
