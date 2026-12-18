'use client';

import {
  AlertCircleIcon,
  CheckCircle2Icon,
  DownloadIcon,
  Loader2Icon,
  UploadIcon,
} from 'lucide-react';
import { useDisplay } from '@/components/i18n/LocaleProvider';
import Link from '@/components/i18n/LocaleLink';
import { useRef, useState } from 'react';
import { toast } from 'react-hot-toast';
import {
  useCommitEmployeeImport,
  useImportTemplate,
  usePreviewEmployeeImport,
} from '@/hooks/use-employee-import';
import { getErrorMessage } from '@/lib/errors';
import type { Translator } from '@/lib/i18n/translate';
import type { EmployeeImportPreview, EmployeeImportResult } from '@/types';

/** The sheet's columns, and what each one has to hold. */
function columnsFor(t: Translator) {
  return [
    [t('import.column.firstName'), t('import.column.firstNameNote')],
    [t('import.column.lastName'), t('import.column.lastNameNote')],
    [t('import.column.email'), t('import.column.emailNote')],
    [t('import.column.phone'), t('import.column.phoneNote')],
    [t('import.column.position'), t('import.column.positionNote')],
    [t('import.column.department'), t('import.column.departmentNote')],
    [t('import.column.joinDate'), t('import.column.joinDateNote')],
    [t('import.column.basicSalary'), t('import.column.basicSalaryNote')],
    [t('import.column.managerEmail'), t('import.column.managerEmailNote')],
  ];
}

function plural(count: number, one: string, many: string) {
  return count === 1 ? one : many;
}

/** One employee or several, and one invitation or several, in either language. */
function words(t: Translator, count: number) {
  return {
    employeeWord: t(
      count === 1 ? 'employees.count.one' : 'employees.count.other',
    ),
    invitationWord: t(
      count === 1 ? 'import.invitation.one' : 'import.invitation.other',
    ),
    rowWord: t(count === 1 ? 'import.row.one' : 'import.row.other'),
  };
}

export default function EmployeeImportView() {
  const { t } = useDisplay();
  const columns = columnsFor(t);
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
      toast.error(getErrorMessage(error, t('import.sheetUnreadable')));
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
        t('import.imported', {
          count: done.created,
          ...words(t, done.created),
        }),
      );
    } catch (error) {
      toast.error(getErrorMessage(error, t('import.nothingImported')));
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
            {t('import.imported', {
              count: result.created,
              ...words(t, result.created),
            })}
          </h1>
          <p className="page-subtitle mb-6">
            {result.invitations.queued > 0
              ? t('import.resultInvited', {
                  count: result.invitations.queued,
                  ...words(t, result.invitations.queued),
                })
              : t('import.resultNoInvite')}
            {result.invitations.failed > 0
              ? ` ${t('import.resultFailed', {
                  count: result.invitations.failed,
                  ...words(t, result.invitations.failed),
                })}`
              : ''}
          </p>
          <div className="flex flex-col justify-center gap-3 sm:flex-row">
            <Link href="/employees" className="btn-primary">
              {t('import.back')}
            </Link>
            <button type="button" onClick={startOver} className="btn-secondary">
              {t('import.importAnother')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="animate-fade-in">
      <div className="mb-6 sm:mb-8">
        <h1 className="page-title">{t('import.title')}</h1>
        <p className="page-subtitle">{t('import.subtitle')}</p>
      </div>

      <div className="card mb-6 p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <label htmlFor="employee-sheet" className="mb-2 block text-sm font-medium text-slate-900">
              {t('import.fileLabel')}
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
            {t('import.downloadTemplate')}
          </button>
        </div>

        <details className="mt-5 text-sm text-slate-600">
          <summary className="cursor-pointer text-slate-900">
            {t('import.columnsSummary')}
          </summary>
          <ul className="mt-3 space-y-1">
            {columns.map(([name, note]) => (
              <li key={name}>
                <span className="font-medium text-slate-900">{name}</span> - {note}
              </li>
            ))}
          </ul>
          <p className="mt-3">{t('import.columnsNote')}</p>
        </details>
      </div>

      {previewing.isPending && (
        <p className="flex items-center gap-2 py-8 text-slate-500">
          <Loader2Icon className="size-4 animate-spin" /> {t('import.reading')}
        </p>
      )}

      {preview && !previewing.isPending && (
        <div className="card p-6">
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <p className="text-sm font-medium text-slate-900">{preview.fileName}</p>
              <p className="text-sm text-slate-500">
                {t('import.summary', {
                  rows: preview.summary.rows,
                  ready: preview.summary.ready,
                  ...words(t, preview.summary.rows),
                })}
                {preview.summary.blocked > 0
                  ? t('import.toFix', { count: preview.summary.blocked })
                  : ''}
                . {t('import.nothingImportedYet')}
              </p>
              {preview.ignoredColumns.length > 0 && (
                <p className="mt-1 text-xs text-slate-400">
                  {t('import.ignored', {
                    columns: preview.ignoredColumns.join(', '),
                  })}
                </p>
              )}
            </div>
            <button type="button" onClick={startOver} className="btn-secondary">
              {t('import.chooseAnother')}
            </button>
          </div>

          <div className="mb-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="text-xs uppercase tracking-wide text-slate-400">
                  <th className="py-2 pr-3 font-medium">{t('import.row')}</th>
                  <th className="py-2 pr-3 font-medium">{t('import.name')}</th>
                  <th className="py-2 pr-3 font-medium">{t('import.email')}</th>
                  <th className="py-2 pr-3 font-medium">{t('import.department')}</th>
                  <th className="py-2 pr-3 font-medium">{t('import.manager')}</th>
                  <th className="py-2 font-medium">{t('import.status')}</th>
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
                        <span className="badge badge-success">{t('import.ready')}</span>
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
                  {t('import.inviteCheckbox')}
                </label>
              ) : (
                <p className="text-slate-500">
                  {t('import.demoNoInvite')}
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
                  ? t('import.blockedHint')
                  : undefined
              }
            >
              {committing.isPending ? (
                <Loader2Icon className="size-4 animate-spin" />
              ) : (
                <UploadIcon size={16} />
              )}
              {t('import.importButton', {
                count: preview.summary.ready,
                ...words(t, preview.summary.ready),
              })}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
