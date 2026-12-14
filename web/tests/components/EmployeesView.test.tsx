import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import EmployeesView from '@/components/employees/EmployeesView';
import { DEPARTMENTS } from '@/lib/constants';
import type { DirectoryEntry, Employee } from '@/types';
import { observedCount, scrollToEnd } from '../mocks/intersection';
import { employeeDirectory } from '../msw/handlers';
import { server } from '../msw/server';
import { renderWithClient } from '../utils/render';

const exportToCSV = vi.hoisted(() => vi.fn(() => true));
vi.mock('@/lib/export-csv', () => ({ exportToCSV }));

const employee = (index: number): Employee => ({
  _id: `e${index}`,
  id: `e${index}`,
  firstName: `Person${index}`,
  lastName: 'Pager',
  email: `person${index}@test.local`,
  phone: '0100',
  position: 'Developer',
  department: 'Engineering',
  basicSalary: 5000,
  allowances: 0,
  deductions: 0,
  employmentStatus: 'ACTIVE',
  joinDate: '2026-01-01T00:00:00.000Z',
  isDeleted: false,
  bio: '',
  managerId: null,
  managerName: null,
  user: { email: `person${index}@test.local`, role: 'EMPLOYEE' },
});

type Respond = (params: URLSearchParams) => {
  data: Employee[];
  nextCursor: string | null;
  total?: number;
};

const inPages: Respond = (params) =>
  params.get('cursor') === 'c2'
    ? { data: [employee(3)], nextCursor: null }
    : { data: [employee(1), employee(2)], nextCursor: 'c2', total: 3 };

function serveList(respond: Respond, seen: URLSearchParams[] = []) {
  return http.get('/api/employees', ({ request }) => {
    const params = new URL(request.url).searchParams;
    seen.push(params);
    return HttpResponse.json(respond(params));
  });
}

async function scrollDown() {
  await waitFor(() => expect(observedCount()).toBeGreaterThan(0));
  act(() => scrollToEnd());
}

describe('EmployeesView', () => {
  it('shows the first page and how many employees there are in total', async () => {
    server.use(serveList(inPages));
    renderWithClient(<EmployeesView />);

    expect(await screen.findByText('Person1 Pager')).toBeInTheDocument();
    expect(screen.getByText('Person2 Pager')).toBeInTheDocument();
    expect(screen.queryByText('Person3 Pager')).not.toBeInTheDocument();
    expect(screen.getByText('3 employees')).toBeInTheDocument();
  });

  it('loads the next page when the end of the list is reached', async () => {
    const seen: URLSearchParams[] = [];
    server.use(serveList(inPages, seen));
    renderWithClient(<EmployeesView />);
    await screen.findByText('Person1 Pager');

    await scrollDown();

    expect(await screen.findByText('Person3 Pager')).toBeInTheDocument();
    expect(screen.getByText('Person1 Pager')).toBeInTheDocument();
    expect(seen.at(-1)?.get('cursor')).toBe('c2');
    expect(seen.at(-1)?.get('limit')).toBe('20');
    expect(await screen.findByText("You've reached the end")).toBeInTheDocument();
  });

  it('sends the search to the server and starts again from the top', async () => {
    const user = userEvent.setup();
    const seen: URLSearchParams[] = [];
    server.use(
      serveList(
        (params) =>
          params.get('search') === 'zed'
            ? { data: [employee(7)], nextCursor: null, total: 1 }
            : inPages(params),
        seen,
      ),
    );
    renderWithClient(<EmployeesView />);
    await screen.findByText('Person1 Pager');
    await scrollDown();
    await screen.findByText('Person3 Pager');

    await user.type(screen.getByLabelText('Search employees'), 'zed');

    expect(await screen.findByText('Person7 Pager')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText('Person1 Pager')).not.toBeInTheDocument());
    expect(seen.at(-1)?.get('search')).toBe('zed');
    expect(seen.at(-1)?.has('cursor')).toBe(false);
    expect(screen.getByText('1 employee')).toBeInTheDocument();
  });

  it('filters by department on the server', async () => {
    const user = userEvent.setup();
    const seen: URLSearchParams[] = [];
    server.use(serveList(inPages, seen));
    renderWithClient(<EmployeesView />);
    await screen.findByText('Person1 Pager');

    await user.selectOptions(screen.getByLabelText('Filter by department'), DEPARTMENTS[0]);

    await waitFor(() => expect(seen.at(-1)?.get('department')).toBe(DEPARTMENTS[0]));
  });

  it('exports every page and not only the ones that are loaded', async () => {
    const user = userEvent.setup();
    const seen: URLSearchParams[] = [];
    server.use(serveList(inPages, seen));
    renderWithClient(<EmployeesView />);
    await screen.findByText('Person1 Pager');

    await user.click(screen.getByRole('button', { name: /Export CSV/ }));

    await waitFor(() => expect(exportToCSV).toHaveBeenCalledTimes(1));
    const rows = (exportToCSV.mock.calls[0] as unknown as [Employee[]])[0];
    expect(rows.map((row) => row.firstName)).toEqual(['Person1', 'Person2', 'Person3']);
    expect(seen.some((params) => params.get('limit') === '50')).toBe(true);
  });

  it('gives the form the whole directory for the manager list', async () => {
    const user = userEvent.setup();
    const boss: DirectoryEntry = {
      id: 'b1',
      firstName: 'Boss',
      lastName: 'One',
      position: 'Lead',
      department: null,
      managerId: null,
      employmentStatus: 'ACTIVE',
      isDeleted: false,
      role: 'EMPLOYEE',
    };
    server.use(serveList(inPages), employeeDirectory([boss]));
    renderWithClient(<EmployeesView />);
    await screen.findByText('Person1 Pager');

    await user.click(screen.getByRole('button', { name: /Add Employee/ }));

    expect(await screen.findByRole('option', { name: 'Boss One · Lead' })).toBeInTheDocument();
  });

  it('says when nothing matches', async () => {
    server.use(serveList(() => ({ data: [], nextCursor: null, total: 0 })));
    renderWithClient(<EmployeesView />);

    expect(await screen.findByText('No employees found')).toBeInTheDocument();
  });

  it('shows a message when the list cannot be loaded', async () => {
    server.use(
      http.get('/api/employees', () => HttpResponse.json({ error: 'Failed' }, { status: 500 })),
    );
    renderWithClient(<EmployeesView />);

    expect(await screen.findByText('Failed to load employees')).toBeInTheDocument();
  });
});
