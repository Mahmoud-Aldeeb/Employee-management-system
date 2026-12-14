import { describe, expect, it } from 'vitest';
import {
  DOCUMENT_TYPE_LABELS,
  documentFileProblem,
  formatFileSize,
} from '@/lib/documents';

const file = (name: string, size: number, type = 'application/pdf') => {
  const content = new Uint8Array(size);
  return new File([content], name, { type });
};

describe('formatFileSize', () => {
  it('reads in the unit that fits', () => {
    expect(formatFileSize(900)).toBe('900 B');
    expect(formatFileSize(2048)).toBe('2 KB');
    expect(formatFileSize(10 * 1024 * 1024)).toBe('10.0 MB');
  });
});

describe('documentFileProblem', () => {
  it('accepts the three types it promises', () => {
    expect(documentFileProblem(file('contract.pdf', 2048))).toBeNull();
    expect(documentFileProblem(file('scan.jpg', 2048, 'image/jpeg'))).toBeNull();
    expect(documentFileProblem(file('photo.PNG', 2048, 'image/png'))).toBeNull();
  });

  it('refuses anything else before it is sent', () => {
    expect(documentFileProblem(file('notes.txt', 10, 'text/plain'))).toBe(
      'Only PDF, JPG and PNG files can be uploaded',
    );
    expect(documentFileProblem(file('empty.pdf', 0))).toBe('The file is empty');
    expect(documentFileProblem(file('big.pdf', 11 * 1024 * 1024))).toBe(
      'Each file must be 10 MB or smaller',
    );
  });
});

describe('DOCUMENT_TYPE_LABELS', () => {
  it('names every type', () => {
    expect(Object.keys(DOCUMENT_TYPE_LABELS)).toEqual([
      'CONTRACT',
      'ID',
      'CERTIFICATE',
      'OTHER',
    ]);
  });
});
