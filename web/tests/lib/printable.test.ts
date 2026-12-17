import { describe, expect, it } from 'vitest';
import { printsAsPdf } from '@/lib/printable';

describe('printsAsPdf', () => {
  it('accepts the Latin names and amounts the PDF writer draws', () => {
    expect(printsAsPdf(['Sara Ali', 'Accountant', 'EGP 5,300.00', ''])).toBe(true);
    expect(printsAsPdf([null, undefined])).toBe(true);
  });

  it('refuses a name in Arabic, which the writer would print as question marks', () => {
    expect(printsAsPdf(['محمد علي'])).toBe(false);
    expect(printsAsPdf(['Sara Ali', 'محمد'])).toBe(false);
  });

  it('refuses anything else outside Latin-1', () => {
    expect(printsAsPdf(['İbrahim'])).toBe(false);
    expect(printsAsPdf(['Αλέξανδρος'])).toBe(false);
  });
});
