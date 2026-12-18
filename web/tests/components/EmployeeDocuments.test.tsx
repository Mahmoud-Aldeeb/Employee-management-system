import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { Toaster } from 'react-hot-toast';
import { describe, expect, it, vi } from 'vitest';
import EmployeeDocuments from '@/components/employees/EmployeeDocuments';
import type { EmployeeDocument } from '@/types';
import { server } from '../msw/server';
import { multipartParts, type MultipartPart } from '../utils/multipart';
import { renderWithClient } from '../utils/render';

const stored = (overrides: Partial<EmployeeDocument> = {}): EmployeeDocument => ({
  id: 'd1',
  employeeId: 'e1',
  type: 'CONTRACT',
  title: '2026 contract',
  name: 'contract.pdf',
  mimeType: 'application/pdf',
  sizeBytes: 2048,
  createdAt: '2026-12-01T10:00:00.000Z',
  downloadUrl: '/employees/e1/documents/d1/file',
  ...overrides,
});

const list = (documents: EmployeeDocument[]) =>
  http.get('/api/employees/e1/documents', () =>
    HttpResponse.json({ data: documents }),
  );

const mineList = (documents: EmployeeDocument[]) =>
  http.get('/api/documents/mine', () => HttpResponse.json({ data: documents }));

function renderMine() {
  renderWithClient(
    <>
      <EmployeeDocuments mine canManage={false} />
      <Toaster />
    </>,
  );
}

function renderDocuments(canManage = true) {
  renderWithClient(
    <>
      <EmployeeDocuments employeeId="e1" canManage={canManage} />
      <Toaster />
    </>,
  );
}

describe('EmployeeDocuments', () => {
  it('lists what is on file with its type and size', async () => {
    server.use(list([stored()]));
    renderDocuments();

    expect(await screen.findByText('2026 contract')).toBeInTheDocument();
    expect(screen.getByText('Contract · contract.pdf · 2 KB')).toBeInTheDocument();
  });

  it('says when there is nothing on file', async () => {
    server.use(list([]));
    renderDocuments();

    expect(await screen.findByText('No documents yet')).toBeInTheDocument();
  });

  it('downloads through the API instead of a public link', async () => {
    let asked = '';
    server.use(
      list([stored()]),
      http.get('/api/employees/e1/documents/d1/file', ({ request }) => {
        asked = new URL(request.url).pathname;
        return new HttpResponse(new Blob(['%PDF-1.4']), {
          headers: { 'Content-Type': 'application/pdf' },
        });
      }),
    );
    Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:file'), revokeObjectURL: vi.fn() });
    renderDocuments(false);

    await userEvent.click(
      await screen.findByRole('button', { name: 'Download contract.pdf' }),
    );

    await waitFor(() => expect(asked).toBe('/api/employees/e1/documents/d1/file'));
  });

  it('deletes a document once the admin confirms', async () => {
    const user = userEvent.setup();
    let deleted = '';
    server.use(
      list([stored()]),
      http.delete('/api/employees/e1/documents/d1', ({ request }) => {
        deleted = new URL(request.url).pathname;
        return HttpResponse.json({ success: true });
      }),
    );
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    renderDocuments();

    await user.click(await screen.findByRole('button', { name: 'Delete contract.pdf' }));

    await waitFor(() => expect(deleted).toBe('/api/employees/e1/documents/d1'));
  });

  it('keeps the employee read only', async () => {
    server.use(list([stored()]));
    renderDocuments(false);

    expect(await screen.findByText('2026 contract')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Upload' })).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Delete contract.pdf' }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Download contract.pdf' }),
    ).toBeInTheDocument();
  });

  it('refuses a file over the size limit before it is sent', async () => {
    const user = userEvent.setup();
    server.use(list([]));
    renderDocuments();

    await user.upload(
      await screen.findByLabelText('Choose a file'),
      new File([new Uint8Array(11 * 1024 * 1024)], 'huge.pdf', {
        type: 'application/pdf',
      }),
    );
    await user.click(screen.getByRole('button', { name: 'Upload' }));

    expect(
      await screen.findByText('Each file must be 10 MB or smaller'),
    ).toBeInTheDocument();
  });

  it('uploads a PDF with its type and label', async () => {
    const user = userEvent.setup();
    let parts: MultipartPart[] = [];
    server.use(
      list([]),
      http.post('/api/employees/e1/documents', async ({ request: incoming }) => {
        parts = await multipartParts(incoming);
        return HttpResponse.json({ success: true, data: stored() }, { status: 201 });
      }),
    );
    renderDocuments();

    await user.selectOptions(await screen.findByLabelText('Type'), 'CERTIFICATE');
    await user.type(screen.getByLabelText('Label (optional)'), 'Safety course');
    await user.upload(
      screen.getByLabelText('Choose a file'),
      new File(['%PDF-1.4'], 'certificate.pdf', { type: 'application/pdf' }),
    );
    await user.click(screen.getByRole('button', { name: 'Upload' }));

    await waitFor(() =>
      expect(parts.map((part) => part.name)).toEqual(['file', 'type', 'title']),
    );
    expect(parts).toEqual([
      {
        name: 'file',
        filename: 'certificate.pdf',
        contentType: 'application/pdf',
        value: '%PDF-1.4',
      },
      { name: 'type', value: 'CERTIFICATE' },
      { name: 'title', value: 'Safety course' },
    ]);
    expect(await screen.findByText('Document uploaded')).toBeInTheDocument();
  });

  it('shows the server message when the upload is refused', async () => {
    const user = userEvent.setup();
    server.use(
      list([]),
      http.post('/api/employees/e1/documents', () =>
        HttpResponse.json(
          { error: 'An employee can have at most 20 documents. Delete one first.' },
          { status: 400 },
        ),
      ),
    );
    renderDocuments();

    await user.upload(
      await screen.findByLabelText('Choose a file'),
      new File(['%PDF-1.4'], 'contract.pdf', { type: 'application/pdf' }),
    );
    await user.click(screen.getByRole('button', { name: 'Upload' }));

    expect(
      await screen.findByText(
        'An employee can have at most 20 documents. Delete one first.',
      ),
    ).toBeInTheDocument();
  });

  it('lets an employee attach a file to their own record', async () => {
    const user = userEvent.setup();
    let parts: MultipartPart[] = [];
    server.use(
      mineList([]),
      http.post('/api/documents/mine', async ({ request: incoming }) => {
        parts = await multipartParts(incoming);
        return HttpResponse.json(
          { success: true, data: stored({ uploadedByMe: true }) },
          { status: 201 },
        );
      }),
    );
    renderMine();

    await user.upload(
      await screen.findByLabelText('Choose a file'),
      new File(['%PDF-1.4'], 'mine.pdf', { type: 'application/pdf' }),
    );
    await user.click(screen.getByRole('button', { name: 'Upload' }));

    await waitFor(() =>
      expect(parts.map((part) => part.name)).toEqual(['file', 'type']),
    );
    expect((await screen.findAllByText('Document uploaded')).length).toBeGreaterThan(0);
  });

  it('offers the employee a delete only on their own upload', async () => {
    server.use(
      mineList([
        stored({ id: 'd1', title: 'My certificate', name: 'mine.pdf', uploadedByMe: true }),
        stored({ id: 'd2', title: 'Filled by the office', name: 'contract.pdf' }),
      ]),
    );
    renderMine();

    expect(
      await screen.findByRole('button', { name: 'Delete mine.pdf' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Delete contract.pdf' }),
    ).not.toBeInTheDocument();
  });
});
