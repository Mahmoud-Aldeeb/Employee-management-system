import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import EmployeeImportView from '@/components/employees/EmployeeImportView';
import type { EmployeeImportPreview, EmployeeImportResult } from '@/types';
import { multipartParts } from '../utils/multipart';
import { server } from '../msw/server';
import { renderWithClient } from '../utils/render';

vi.mock('@/lib/download', () => ({ saveBlob: vi.fn() }));

const values = (overrides: Partial<EmployeeImportPreview['rows'][number]['values']> = {}) => ({
  firstName: 'Mona',
  lastName: 'Hassan',
  email: 'mona@test.local',
  phone: '01000000000',
  position: 'Developer',
  department: 'Engineering',
  joinDate: '2026-01-15',
  basicSalary: 5000,
  managerEmail: '',
  ...overrides,
});

const preview = (overrides: Partial<EmployeeImportPreview> = {}): EmployeeImportPreview => ({
  batchId: 'b1',
  fileName: 'staff.xlsx',
  canInvite: true,
  rows: [{ rowNumber: 2, values: values(), errors: [] }],
  summary: { rows: 1, ready: 1, blocked: 0 },
  ignoredColumns: [],
  ...overrides,
});

const imported = (overrides: Partial<EmployeeImportResult> = {}): EmployeeImportResult => ({
  batchId: 'b1',
  status: 'COMMITTED',
  created: 1,
  invitations: { queued: 1, failed: 0 },
  employees: [
    {
      rowNumber: 2,
      employeeId: 'e1',
      email: 'mona@test.local',
      invite: 'QUEUED',
    },
  ],
  alreadyCommitted: false,
  ...overrides,
});

const sheetFile = () =>
  new File([new Uint8Array([1, 2, 3])], 'staff.xlsx', {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });

async function chooseSheet(body: EmployeeImportPreview = preview()) {
  let asked: Awaited<ReturnType<typeof multipartParts>> = [];
  server.use(
    http.post('/api/employees/import/preview', async ({ request }) => {
      asked = await multipartParts(request);
      return HttpResponse.json(body);
    }),
  );

  const user = userEvent.setup();
  renderWithClient(<EmployeeImportView />);
  await user.upload(screen.getByLabelText('Employee sheet (.xlsx)'), sheetFile());
  await waitFor(() => expect(screen.getByText('staff.xlsx')).toBeInTheDocument());

  return { user, asked: () => asked };
}

describe('EmployeeImportView', () => {
  it('shows every row and says nothing has been imported yet', async () => {
    await chooseSheet();

    expect(screen.getByText('1 row: 1 ready. Nothing has been imported yet.')).toBeInTheDocument();
    expect(screen.getByText('Mona Hassan')).toBeInTheDocument();
    expect(screen.getByText('mona@test.local')).toBeInTheDocument();
    expect(screen.getByText('Ready')).toBeInTheDocument();
  });

  it('sends the sheet the admin chose', async () => {
    const { asked } = await chooseSheet();

    expect(asked()).toHaveLength(1);
    expect(asked()[0]).toMatchObject({ name: 'file', filename: 'staff.xlsx' });
  });

  it('marks the rows that cannot be imported and holds the import', async () => {
    await chooseSheet(
      preview({
        rows: [
          { rowNumber: 2, values: values(), errors: [] },
          {
            rowNumber: 3,
            values: values({ email: 'omar@test.local', department: 'Legal' }),
            errors: ['"Legal" is not a department. Use one of: Engineering'],
          },
        ],
        summary: { rows: 2, ready: 1, blocked: 1 },
      }),
    );

    expect(
      screen.getByText('"Legal" is not a department. Use one of: Engineering'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Import 1 employee' })).toBeDisabled();
  });

  it('imports the ready rows and says how many invitations went out', async () => {
    const { user } = await chooseSheet(
      preview({
        rows: [
          { rowNumber: 2, values: values(), errors: [] },
          {
            rowNumber: 3,
            values: values({ email: 'omar@test.local', firstName: 'Omar' }),
            errors: [],
          },
        ],
        summary: { rows: 2, ready: 2, blocked: 0 },
      }),
    );

    let sent: unknown = null;
    server.use(
      http.post('/api/employees/import/commit', async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json(imported({ created: 2, invitations: { queued: 2, failed: 0 } }));
      }),
    );

    await user.click(screen.getByRole('button', { name: 'Import 2 employees' }));

    expect(
      await screen.findByRole('heading', { name: '2 employees imported' }),
    ).toBeInTheDocument();
    expect(screen.getByText('2 invitations were emailed so they can set a password.')).toBeInTheDocument();
    expect(sent).toEqual({ batchId: 'b1', sendInvitations: true });
  });

  it('can import without emailing anyone', async () => {
    const { user } = await chooseSheet();
    let sent: unknown = null;
    server.use(
      http.post('/api/employees/import/commit', async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json(imported({ invitations: { queued: 0, failed: 0 } }));
      }),
    );

    await user.click(
      screen.getByLabelText('Email each new employee an invitation to set a password'),
    );
    await user.click(screen.getByRole('button', { name: 'Import 1 employee' }));

    expect(await screen.findByRole('heading', { name: '1 employee imported' })).toBeInTheDocument();
    expect(sent).toEqual({ batchId: 'b1', sendInvitations: false });
    expect(
      screen.getByText('No invitation was emailed. You can send one from the employees list whenever you like.'),
    ).toBeInTheDocument();
  });

  it('leaves out the invitation choice for the demo account', async () => {
    await chooseSheet(preview({ canInvite: false }));

    expect(
      screen.queryByLabelText('Email each new employee an invitation to set a password'),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText('The demo account cannot send invitations, so the employees are created without one.'),
    ).toBeInTheDocument();
  });

  it('writes the import screen in Arabic', async () => {
    server.use(
      http.post('/api/employees/import/preview', () => HttpResponse.json(preview())),
    );
    const user = userEvent.setup();
    renderWithClient(<EmployeeImportView />, 'ar');

    expect(
      screen.getByRole('heading', { name: 'استيراد الموظفين' }),
    ).toBeVisible();
    expect(
      screen.getByText('ما الأعمدة المطلوبة في الملف؟'),
    ).toBeInTheDocument();

    await user.upload(screen.getByLabelText('ملف الموظفين (.xlsx)'), sheetFile());
    await waitFor(() => expect(screen.getByText('staff.xlsx')).toBeInTheDocument());

    expect(
      screen.getByText('1 صف: 1 جاهز. لم يتم استيراد شيء بعد.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'الصف' })).toBeInTheDocument();
    expect(screen.getByText('جاهز')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'استيراد 1 موظف' }),
    ).toBeVisible();
  });
});
