'use client';

import {
  AlertCircleIcon,
  CheckCircle2Icon,
  DownloadIcon,
  Loader2Icon,
  UploadIcon,
} from 'lucide-react';
import Link from '@/components/i18n/LocaleLink';
import { useRef, useState } from 'react';
import { toast } from 'react-hot-toast';
import {
  useCommitEmployeeImport,
  useImportTemplate,
  usePreviewEmployeeImport,
} from '@/hooks/use-employee-import';
import { getErrorMessage } from '@/lib/errors';
import type { EmployeeImportPreview, EmployeeImportResult } from '@/types';

const COLUMNS = [
  ['First name', 'required'],
  ['Last name', 'required'],
  ['Work email', 'required, one that has no account yet'],
  ['Phone', 'required'],
  ['Position', 'required'],
  ['Department', 'one of the departments in the settings; the first one when empty'],
  ['Join date', 'required, as 2026-01-15'],
  ['Basic salary', 'a number; empty means 0'],
  ['Manager email', 'the email of an employee already here, or of another row in the same sheet'],
];

function plural(count: number, one: string, many: string) {
  return count === 1 ? one : many;
}

export default function EmployeeImportView() {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<EmployeeImportPreview | null>(null);
  const [result, setResult] = useState<EmployeeImportResult | null>(null);
  const [sendInvitations, setSendInvitations] = useState(true);

  const previewing = usePreviewEmployeeImport();
  const committing = useCommitEmployeeImport();
  const template = useImportTemplate();

  const read = async (chosen: File) => {
    setFile(chosen);
    setResult(null);
    try {
      setPreview(await previewing.mutateAsync(chosen));
    } catch (error) {
      setPreview(null);
      toast.error(getErrorMessage(error, 'That sheet could not be read'));
    }
  };

  const choose = (chosen: File | null) => {
    if (chosen) void read(chosen);
  };

  const commit = async () => {
    if (!preview) return;

    try {
      const done = await committing.mutateAsync({
        batchId: preview.batchId,
        sendInvitations,
      });
      setResult(done);
      setPreview(null);
      setFile(null);
      if (input.current) input.current.value = '';
      toast.success(
        `${done.created} ${plural(done.created, 'employee', 'employees')} imported`,
      );
    } catch (error) {
      toast.error(getErrorMessage(error, 'Nothing was imported'));
      // The rows may have stopped passing while they were being reviewed, so
      // the sheet is read again and the new problems take the old ones' place.
      if (file) await read(file);
    }
  };

  const startOver = () => {
    setPreview(null);
    setResult(null);
    setFile(null);
    if (input.current) {
      input.current.value = '';
      input.current.click();
    }
  };

  if (result) {
    return (
      <div className="animate-fade-in mx-auto max-w-2xl">
        <div className="card p-8 text-center">
          <CheckCircle2Icon className="mx-auto mb-4 size-10 text-emerald-500" />
          <h1 className="page-title mb-2">
            {result.created} {plural(result.created, 'employee', 'employees')}{' '}
            imported
          </h1>
          <p className="page-subtitle mb-6">
            {result.invitations.queued > 0
              ? `${result.invitations.queued} ${plural(result.invitations.queued, 'invitation was', 'invitations were')} emailed so they can set a password.`
              : 'No invitation was emailed. You can send one from the employees list whenever you like.'}
            {result.invitations.failed > 0
              ? ` ${result.invitations.failed} ${plural(result.invitations.failed, 'invitation', 'invitations')} could not be sent; use Resend invite on the employee.`
              : ''}
          </p>
          <div className="flex flex-col justify-center gap-3 sm:flex-row">
            <Link href="/employees" className="btn-primary">
              Back to employees
            </Link>
            <button type="button" onClick={startOver} className="btn-secondary">
              Import another sheet
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="animate-fade-in">
      <div className="mb-6 sm:mb-8">
        <h1 className="page-title">Import employees</h1>
        <p className="page-subtitle">
          Upload a sheet, check every row, then import. Nothing is created until
          you press the import button, and no invitation is emailed before that.
        </p>
      </div>

      <div className="card mb-6 p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <label htmlFor="employee-sheet" className="mb-2 block text-sm font-medium text-slate-900">
              Employee sheet (.xlsx)
            </label>
            <input
              ref={input}
              id="employee-sheet"
              type="file"
              accept=".xlsx"
              className="block w-full text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-900 file:px-3 file:py-2 file:text-sm file:text-white hover:file:bg-slate-800"
              onChange={(event) => choose(event.target.files?.[0] ?? null)}
            />
          </div>
          <button
            type="button"
            onClick={() => template.mutate()}
            disabled={template.isPending}
            className="btn-secondary flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {template.isPending ? (
              <Loader2Icon className="size-4 animate-spin" />
            ) : (
              <DownloadIcon size={16} />
            )}
            Download the template
          </button>
        </div>

        <details className="mt-5 text-sm text-slate-600">
          <summary className="cursor-pointer text-slate-900">
            Which columns does the sheet need?
          </summary>
          <ul className="mt-3 space-y-1">
            {COLUMNS.map(([name, note]) => (
              <li key={name}>
                <span className="font-medium text-slate-900">{name}</span> - {note}
              </li>
            ))}
          </ul>
          <p className="mt-3">
            The header row names the columns, in any order. An employee whose
            Manager email is empty waits for an admin to approve their leave
            until a manager is set.
          </p>
        </details>
      </div>

      {previewing.isPending && (
        <p className="flex items-center gap-2 py-8 text-slate-500">
          <Loader2Icon className="size-4 animate-spin" /> Reading the sheet
        </p>
      )}

      {preview && !previewing.isPending && (
        <div className="card p-6">
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <p className="text-sm font-medium text-slate-900">{preview.fileName}</p>
              <p className="text-sm text-slate-500">
                {preview.summary.rows}{' '}
                {plural(preview.summary.rows, 'row', 'rows')}:{' '}
                {preview.summary.ready} ready
                {preview.summary.blocked > 0
                  ? `, ${preview.summary.blocked} to fix`
                  : ''}
                . Nothing has been imported yet.
              </p>
              {preview.ignoredColumns.length > 0 && (
                <p className="mt-1 text-xs text-slate-400">
                  Ignored: {preview.ignoredColumns.join(', ')}
                </p>
              )}
            </div>
            <button type="button" onClick={startOver} className="btn-secondary">
              Choose another sheet
            </button>
          </div>

          <div className="mb-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="text-xs uppercase tracking-wide text-slate-400">
                  <th className="py-2 pr-3 font-medium">Row</th>
                  <th className="py-2 pr-3 font-medium">Name</th>
                  <th className="py-2 pr-3 font-medium">Email</th>
                  <th className="py-2 pr-3 font-medium">Department</th>
                  <th className="py-2 pr-3 font-medium">Manager</th>
                  <th className="py-2 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {preview.rows.map((row) => (
                  <tr key={row.rowNumber} className="border-t border-slate-100 align-top">
                    <td className="py-2 pr-3 text-slate-400">{row.rowNumber}</td>
                    <td className="py-2 pr-3 font-medium text-slate-900">
                      {`${row.values.firstName} ${row.values.lastName}`.trim() || '-'}
                    </td>
                    <td className="py-2 pr-3 text-slate-600">
                      {row.values.email || '-'}
                    </td>
                    <td className="py-2 pr-3 text-slate-600">
                      {row.values.department || '-'}
                    </td>
                    <td className="py-2 pr-3 text-slate-600">
                      {row.values.managerEmail || '-'}
                    </td>
                    <td className="py-2">
                      {row.errors.length === 0 ? (
                        <span className="badge badge-success">Ready</span>
                      ) : (
                        <ul className="space-y-1 text-red-600">
                          {row.errors.map((error) => (
                            <li key={error} className="flex items-start gap-1">
                              <AlertCircleIcon className="mt-0.5 size-3.5 shrink-0" />
                              <span>{error}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="text-sm">
              {preview.canInvite ? (
                <label className="flex items-center gap-2 text-slate-700">
                  <input
                    type="checkbox"
                    checked={sendInvitations}
                    onChange={(event) => setSendInvitations(event.target.checked)}
                  />
                  Email each new employee an invitation to set a password
                </label>
              ) : (
                <p className="text-slate-500">
                  The demo account cannot send invitations, so the employees are
                  created without one.
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={commit}
              disabled={committing.isPending || preview.summary.blocked > 0}
              className="btn-primary flex items-center justify-center gap-2 disabled:opacity-50"
              title={
                preview.summary.blocked > 0
                  ? 'Fix the rows marked in red in the sheet, then upload it again'
                  : undefined
              }
            >
              {committing.isPending ? (
                <Loader2Icon className="size-4 animate-spin" />
              ) : (
                <UploadIcon size={16} />
              )}
              Import {preview.summary.ready}{' '}
              {plural(preview.summary.ready, 'employee', 'employees')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
