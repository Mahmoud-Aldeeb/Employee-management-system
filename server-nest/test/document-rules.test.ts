import { describe, expect, it } from 'vitest';
import {
  attachmentHeader,
  DEMO_MAX_DOCUMENT_BYTES,
  documentProblem,
  isStoredName,
  limitsFor,
  MAX_DOCUMENT_BYTES,
  safeOriginalName,
  sniffDocumentType,
  storedNameFor,
  type UploadedDocument,
} from '../src/documents/document-rules.js';

const pdf = Buffer.from('%PDF-1.7\n');
const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00]);
const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const file = (overrides: Partial<UploadedDocument>): UploadedDocument => ({
  originalname: 'file.pdf',
  mimetype: 'application/pdf',
  size: pdf.length,
  buffer: pdf,
  ...overrides,
});

describe('document types', () => {
  it('reads the type from the bytes, not from the name', () => {
    expect(sniffDocumentType(pdf)).toBe('application/pdf');
    expect(sniffDocumentType(jpeg)).toBe('image/jpeg');
    expect(sniffDocumentType(png)).toBe('image/png');
    expect(sniffDocumentType(Buffer.from('<html></html>'))).toBeNull();
  });

  it('accepts the three types it promises', () => {
    expect(documentProblem(file({}))).toBeNull();
    expect(
      documentProblem(
        file({ mimetype: 'image/jpeg', buffer: jpeg, size: jpeg.length }),
      ),
    ).toBeNull();
    expect(
      documentProblem(
        file({ mimetype: 'image/png', buffer: png, size: png.length }),
      ),
    ).toBeNull();
  });

  it('refuses anything else', () => {
    expect(
      documentProblem(
        file({ mimetype: 'text/plain', buffer: Buffer.from('hello') }),
      ),
    ).toBe('Only PDF, JPG and PNG files can be uploaded');
    expect(
      documentProblem(file({ buffer: Buffer.from('not a pdf'), size: 9 })),
    ).toBe('Only PDF, JPG and PNG files can be uploaded');
  });

  it('refuses a name that hides different bytes', () => {
    expect(
      documentProblem(
        file({ mimetype: 'application/pdf', buffer: png, size: png.length }),
      ),
    ).toBe('The file content does not match its type');
  });

  it('refuses an empty or oversized file', () => {
    expect(documentProblem(file({ buffer: Buffer.alloc(0), size: 0 }))).toBe(
      'The file is empty',
    );
    expect(
      documentProblem(file({ size: MAX_DOCUMENT_BYTES + 1 })),
    ).toBe('Each file must be 10 MB or smaller');
  });
});

describe('demo limits', () => {
  const sized = (bytes: number) => ({
    originalname: 'a.png',
    mimetype: 'image/png',
    size: bytes,
    buffer: Buffer.concat([png, Buffer.alloc(Math.max(0, bytes - png.length))]),
  });

  it('gives a demo upload two megabytes and everyone else ten', () => {
    expect(limitsFor(true).maxBytes).toBe(DEMO_MAX_DOCUMENT_BYTES);
    expect(limitsFor(false).maxBytes).toBe(MAX_DOCUMENT_BYTES);
    expect(limitsFor(true).maxPerEmployee).toBe(3);
    expect(limitsFor(false).maxPerEmployee).toBe(20);
  });

  it('refuses a demo file over its smaller limit, and says which limit', () => {
    expect(documentProblem(sized(3 * 1024 * 1024), limitsFor(true))).toBe(
      'Each file must be 2 MB or smaller',
    );
    expect(documentProblem(sized(3 * 1024 * 1024), limitsFor(false))).toBeNull();
  });
});

describe('names', () => {
  it('keeps the readable name but drops any path', () => {
    expect(safeOriginalName('../../etc/passwd.pdf')).toBe('passwd.pdf');
    expect(safeOriginalName('C:\\Users\\hr\\contract.pdf')).toBe('contract.pdf');
    expect(safeOriginalName('   ')).toBe('document');
    expect(safeOriginalName(undefined)).toBe('document');
    expect(safeOriginalName('a'.repeat(400))).toHaveLength(120);
  });

  it('generates a stored name nothing can climb out of', () => {
    const stored = storedNameFor('image/png');

    expect(stored).toMatch(/^[a-f0-9]{32}\.png$/);
    expect(isStoredName(stored)).toBe(true);
    expect(isStoredName('../escape.pdf')).toBe(false);
    expect(isStoredName('passwd.png')).toBe(false);
  });

  it('sends the file as an attachment with a safe header', () => {
    expect(attachmentHeader('contract.pdf')).toBe(
      'attachment; filename="contract.pdf"; filename*=UTF-8\'\'contract.pdf',
    );
    expect(attachmentHeader('عقد.pdf')).toBe(
      'attachment; filename="___.pdf"; filename*=UTF-8\'\'%D8%B9%D9%82%D8%AF.pdf',
    );
  });
});
