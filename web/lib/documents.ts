import { ENGLISH_DISPLAY, type Display } from '@/lib/i18n/display';
import { formatDecimal, formatNumber } from '@/lib/i18n/format';
import type { MessageKey } from '@/lib/i18n/messages';
import type { DocumentType, EmployeeDocument } from '@/types';

export const DOCUMENT_TYPES: readonly DocumentType[] = [
  'CONTRACT',
  'ID',
  'CERTIFICATE',
  'OTHER',
];

export const DOCUMENT_TYPE_LABELS: Record<DocumentType, string> = {
  CONTRACT: 'Contract',
  ID: 'ID or passport',
  CERTIFICATE: 'Certificate',
  OTHER: 'Other',
};

const DOCUMENT_TYPE_KEYS: Record<DocumentType, MessageKey> = {
  CONTRACT: 'documents.type.CONTRACT',
  ID: 'documents.type.ID',
  CERTIFICATE: 'documents.type.CERTIFICATE',
  OTHER: 'documents.type.OTHER',
};

/** The document's kind in the reader's language. */
export function documentTypeLabel(
  type: DocumentType,
  display: Display = ENGLISH_DISPLAY,
) {
  return display.t(DOCUMENT_TYPE_KEYS[type]);
}

export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;
export const ACCEPTED_DOCUMENT_TYPES = '.pdf,.jpg,.jpeg,.png';

export function formatFileSize(
  bytes: number,
  display: Display = ENGLISH_DISPLAY,
) {
  const { locale } = display;
  if (bytes < 1024) return `${formatNumber(locale, bytes)} B`;
  if (bytes < 1024 * 1024) {
    return `${formatNumber(locale, Math.round(bytes / 1024))} KB`;
  }
  return `${formatDecimal(locale, bytes / (1024 * 1024), 1)} MB`;
}

/** The check the browser can do before the file is sent at all. */
export function documentFileProblem(
  file: File,
  display: Display = ENGLISH_DISPLAY,
) {
  if (file.size === 0) return display.t('documents.problem.empty');
  if (file.size > MAX_DOCUMENT_BYTES) {
    return display.t('documents.problem.tooBig');
  }

  const extension = file.name.split('.').pop()?.toLowerCase();
  if (!extension || !['pdf', 'jpg', 'jpeg', 'png'].includes(extension)) {
    return display.t('documents.problem.type');
  }

  return null;
}

/** Saves a document through the API, which is the only way to read one. */
export async function saveDocumentFile(
  request: (url: string) => Promise<Blob>,
  file: EmployeeDocument,
) {
  const blob = await request(file.downloadUrl);
  const url = URL.createObjectURL(blob);
  const link = window.document.createElement('a');

  link.href = url;
  link.download = file.name;
  window.document.body.appendChild(link);
  link.click();
  link.remove();
  // The browser reads the blob after the click, so the URL has to outlive it.
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
