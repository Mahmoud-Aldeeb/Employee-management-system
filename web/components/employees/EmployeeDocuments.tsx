'use client';

import { DownloadIcon, FileTextIcon, Loader2Icon, Trash2Icon, UploadIcon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'react-hot-toast';
import { useDisplay } from '@/components/i18n/LocaleProvider';
import Field from '@/components/ui/Field';
import {
  useDeleteDocument,
  useDownloadDocument,
  useEmployeeDocuments,
  useMyDocuments,
  useUploadDocument,
} from '@/hooks/use-documents';
import {
  ACCEPTED_DOCUMENT_TYPES,
  DOCUMENT_TYPES,
  documentFileProblem,
  documentTypeLabel,
  formatFileSize,
} from '@/lib/documents';
import { getErrorMessage } from '@/lib/errors';
import type { DocumentType } from '@/types';

interface EmployeeDocumentsProps {
  /** The employee whose files these are, unless the reader is that employee. */
  employeeId?: string;
  /** Read the signed-in employee's own files instead of one employee record. */
  mine?: boolean;
  /** Only the admins who manage the employee can add or remove files. */
  canManage: boolean;
}

export default function EmployeeDocuments({
  employeeId,
  mine = false,
  canManage,
}: EmployeeDocumentsProps) {
  const display = useDisplay();
  const { t } = display;
  const byEmployee = useEmployeeDocuments(employeeId ?? null, !mine);
  const own = useMyDocuments(mine);
  const documents = mine ? own : byEmployee;
  const upload = useUploadDocument();
  const remove = useDeleteDocument();
  const download = useDownloadDocument();
  const fileInput = useRef<HTMLInputElement>(null);
  const [type, setType] = useState<DocumentType>('CONTRACT');
  const [title, setTitle] = useState('');
  const [chosen, setChosen] = useState<File | null>(null);
  const canAdd = mine || (canManage && Boolean(employeeId));

  useEffect(() => {
    if (documents.isError) {
      toast.error(
        getErrorMessage(documents.error, t('documents.loadFailed')),
      );
    }
  }, [documents.isError, documents.error, t]);

  const send = async () => {
    if (!chosen) {
      toast.error(t('documents.chooseFirst'));
      return;
    }

    const problem = documentFileProblem(chosen, display);
    if (problem) {
      toast.error(problem);
      return;
    }

    try {
      await upload.mutateAsync({
        employeeId: mine ? undefined : employeeId,
        file: chosen,
        type,
        title: title.trim() || undefined,
      });
      toast.success(t('documents.uploaded'));
      setChosen(null);
      setTitle('');
      if (fileInput.current) fileInput.current.value = '';
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const removeDocument = async (id: string, name: string) => {
    if (!window.confirm(t('documents.deleteConfirm', { name }))) return;

    try {
      await remove.mutateAsync({
        employeeId: mine ? undefined : employeeId,
        documentId: id,
      });
      toast.success(t('documents.deleted'));
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const save = async (document: Parameters<typeof download.mutate>[0]) => {
    try {
      await download.mutateAsync(document);
    } catch (error) {
      toast.error(getErrorMessage(error, t('documents.downloadFailed')));
    }
  };

  const rows = documents.data ?? [];
  // An admin removes any file on the record; an employee only what they uploaded.
  const canDelete = (document: { uploadedByMe?: boolean }) =>
    canManage && employeeId ? true : mine && Boolean(document.uploadedByMe);

  return (
    <section aria-label={t('documents.sectionAria')} className="space-y-5">
      {canAdd && (
        <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
          <p className="mb-3 text-sm font-medium text-slate-900">
            {t('documents.addTitle')}
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t('documents.typeLabel')} htmlFor="documentType">
              <select
                id="documentType"
                value={type}
                onChange={(event) => setType(event.target.value as DocumentType)}
              >
                {DOCUMENT_TYPES.map((value) => (
                  <option key={value} value={value}>
                    {documentTypeLabel(value, display)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t('documents.titleLabel')} htmlFor="documentTitle">
              <input
                id="documentTitle"
                value={title}
                maxLength={120}
                placeholder={t('documents.titlePlaceholder')}
                onChange={(event) => setTitle(event.target.value)}
              />
            </Field>
          </div>
          <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center">
            <input
              ref={fileInput}
              type="file"
              aria-label={t('documents.chooseFile')}
              accept={ACCEPTED_DOCUMENT_TYPES}
              onChange={(event) => setChosen(event.target.files?.[0] ?? null)}
              className="block w-full text-sm text-slate-600 file:mr-3 file:rounded-md file:border-0 file:bg-white file:px-3 file:py-2 file:text-sm file:font-medium file:text-slate-700 file:shadow-sm"
            />
            <button
              type="button"
              onClick={send}
              disabled={upload.isPending}
              className="btn-primary flex items-center justify-center gap-2 sm:w-auto"
            >
              {upload.isPending ? (
                <Loader2Icon className="size-4 animate-spin" />
              ) : (
                <UploadIcon className="size-4" />
              )}
              {t('documents.upload')}
            </button>
          </div>
          <p className="mt-2 text-xs text-slate-500">{t('documents.hint')}</p>
        </div>
      )}

      {documents.isPending ? (
        <div className="flex justify-center py-6">
          <Loader2Icon className="size-5 animate-spin text-slate-400" />
        </div>
      ) : rows.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-200 py-10 text-center text-sm text-slate-400">
          {t('documents.empty')}
        </p>
      ) : (
        <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200">
          {rows.map((document) => (
            <li key={document.id} className="flex items-center gap-3 bg-white p-3">
              <span className="rounded-lg bg-slate-100 p-2">
                <FileTextIcon className="size-4 text-slate-500" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-slate-900">
                  {document.title || document.name}
                </p>
                <p className="truncate text-xs text-slate-500">
                  {[
                    documentTypeLabel(document.type, display),
                    document.title ? document.name : null,
                    formatFileSize(document.sizeBytes, display),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void save(document)}
                aria-label={t('documents.download', { name: document.name })}
                className="flex size-9 items-center justify-center rounded-md border border-slate-200 text-slate-600 transition-colors hover:border-indigo-200 hover:text-indigo-600"
              >
                <DownloadIcon className="size-4" />
              </button>
              {canDelete(document) && (
                <button
                  type="button"
                  onClick={() => void removeDocument(document.id, document.name)}
                  aria-label={t('documents.delete', { name: document.name })}
                  className="flex size-9 items-center justify-center rounded-md border border-slate-200 text-slate-600 transition-colors hover:border-rose-200 hover:text-rose-600"
                >
                  <Trash2Icon className="size-4" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
