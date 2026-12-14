import { randomBytes } from 'crypto';

export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;
export const MAX_DOCUMENTS_PER_EMPLOYEE = 20;
export const MAX_ORIGINAL_NAME = 120;
export const MAX_DOCUMENT_TITLE = 120;

export type AllowedMime = 'application/pdf' | 'image/jpeg' | 'image/png';

const EXTENSIONS: Record<AllowedMime, string> = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/png': 'png',
};

/** Browsers and phones label the same few bytes in slightly different ways. */
const MIME_ALIASES: Record<string, AllowedMime> = {
  'application/pdf': 'application/pdf',
  'application/x-pdf': 'application/pdf',
  'image/jpeg': 'image/jpeg',
  'image/jpg': 'image/jpeg',
  'image/pjpeg': 'image/jpeg',
  'image/png': 'image/png',
  'image/x-png': 'image/png',
};

export interface UploadedDocument {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

const STARTS_WITH = (bytes: readonly number[]) => (buffer: Buffer) =>
  buffer.length >= bytes.length &&
  bytes.every((byte, index) => buffer[index] === byte);

const SIGNATURES: ReadonlyArray<{
  mime: AllowedMime;
  matches: (buffer: Buffer) => boolean;
}> = [
  { mime: 'application/pdf', matches: STARTS_WITH([0x25, 0x50, 0x44, 0x46]) },
  { mime: 'image/jpeg', matches: STARTS_WITH([0xff, 0xd8, 0xff]) },
  {
    mime: 'image/png',
    matches: STARTS_WITH([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  },
];

/** The type the bytes really are, whatever the upload claims. */
export function sniffDocumentType(buffer: Buffer): AllowedMime | null {
  return SIGNATURES.find((signature) => signature.matches(buffer))?.mime ?? null;
}

export function documentProblem(file: UploadedDocument): string | null {
  if (file.size === 0 || file.buffer.length === 0) {
    return 'The file is empty';
  }
  if (file.size > MAX_DOCUMENT_BYTES) {
    return 'Each file must be 10 MB or smaller';
  }

  const real = sniffDocumentType(file.buffer);
  if (!real) return 'Only PDF, JPG and PNG files can be uploaded';

  const claimed = MIME_ALIASES[file.mimetype.toLowerCase()];
  if (claimed !== real) {
    return 'The file content does not match its type';
  }

  return null;
}

function withoutControlCharacters(value: string) {
  return [...value]
    .filter((character) => character >= ' ' && character !== '\u007f')
    .join('');
}

/**
 * The name the employee gave the file, kept for display and for the download
 * header. It never touches the disk: the stored name is generated.
 */
export function safeOriginalName(name: string | undefined) {
  const base = withoutControlCharacters(
    (name ?? '').split(/[\\/]/).pop() ?? '',
  ).trim();

  if (!base) return 'document';
  return base.slice(0, MAX_ORIGINAL_NAME);
}

/** A name nothing can escape the storage folder with. */
export function storedNameFor(mime: AllowedMime) {
  return `${randomBytes(16).toString('hex')}.${EXTENSIONS[mime]}`;
}

const STORED_NAME = /^[a-f0-9]{32}\.(pdf|jpg|png)$/;

export function isStoredName(name: string) {
  return STORED_NAME.test(name);
}

/** RFC 6266: a plain fallback plus the real name in UTF-8. */
export function attachmentHeader(name: string) {
  const fallback = name.replace(/[^\x20-\x7e]/g, '_').replace(/"/g, "'");
  return `attachment; filename="${fallback}"; filename*=UTF-8''${encodeURIComponent(name)}`;
}
