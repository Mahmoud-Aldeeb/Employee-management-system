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

export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;
export const ACCEPTED_DOCUMENT_TYPES = '.pdf,.jpg,.jpeg,.png';

export function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** The check the browser can do before the file is sent at all. */
export function documentFileProblem(file: File) {
  if (file.size === 0) return 'The file is empty';
  if (file.size > MAX_DOCUMENT_BYTES) return 'Each file must be 10 MB or smaller';

  const extension = file.name.split('.').pop()?.toLowerCase();
  if (!extension || !['pdf', 'jpg', 'jpeg', 'png'].includes(extension)) {
    return 'Only PDF, JPG and PNG files can be uploaded';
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
