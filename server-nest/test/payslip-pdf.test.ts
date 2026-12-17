import { describe, expect, it } from 'vitest';
import {
  buildPayslipPdf,
  pdfText,
  textWidth,
  unprintableValues,
  type PayslipPdfInput,
} from '../src/payslips/payslip-pdf.js';

const input = (overrides: Record<string, unknown> = {}) =>
  ({
    companyName: 'Northwind Trading',
    currency: 'EGP',
    periodName: 'November 2026',
    employee: {
      firstName: 'Sara',
      lastName: 'Ali',
      position: 'Accountant',
      department: 'Finance',
      email: 'sara@test.local',
    },
    pay: {
      basicSalary: 6000,
      allowances: 600,
      deductions: 1000,
      netSalary: 5600,
      earningLines: [
        { label: 'Housing allowance', detail: '', amount: 400 },
        { label: 'Transport allowance', detail: '', amount: 200 },
      ],
      deductionLines: [
        {
          label: 'Social insurance',
          detail: '5% of basic',
          amount: 300,
        },
        {
          label: 'Absence',
          detail: '2 days × 1 day pay at EGP 200.00 a day',
          amount: 400,
        },
        {
          label: 'Lateness',
          detail: '3 days late × 0.5 day pay',
          amount: 300,
        },
      ],
    },
    generatedAt: new Date('2026-12-01T09:00:00.000Z'),
    ...overrides,
  }) as PayslipPdfInput;

const pdf = (overrides: Record<string, unknown> = {}) =>
  buildPayslipPdf(input(overrides));

/** The byte offset the trailer points at, which has to be the xref table. */
function startXrefOffset(buffer: Buffer) {
  const text = buffer.toString('latin1');
  const match = /startxref\n(\d+)\n%%EOF\n$/.exec(text);
  return match ? Number(match[1]) : null;
}

describe('payslip PDF', () => {
  it('names the values the two standard faces cannot print', () => {
    const latin = input();
    expect(unprintableValues(latin)).toEqual([]);

    expect(
      unprintableValues({
        ...latin,
        employee: { ...latin.employee, firstName: 'محمد' },
      }),
    ).toEqual(['محمد']);

    expect(
      unprintableValues({
        ...latin,
        pay: {
          ...latin.pay,
          deductionLines: [{ label: 'غياب', detail: 'x', amount: 10 }],
        },
      }),
    ).toEqual(['غياب']);
  });
  it('writes a PDF whose trailer points at its own xref table', () => {
    const buffer = pdf();
    const text = buffer.toString('latin1');

    expect(text.startsWith('%PDF-1.4\n')).toBe(true);
    expect(text.endsWith('%%EOF\n')).toBe(true);

    const offset = startXrefOffset(buffer);
    expect(offset).not.toBeNull();
    expect(text.slice(offset!, offset! + 4)).toBe('xref');
    expect(text).toContain('trailer\n<< /Size 7 /Root 1 0 R >>');
  });

  it('states the length of the content stream in bytes', () => {
    const text = pdf().toString('latin1');
    const declared = Number(/\/Length (\d+) >>\nstream\n/.exec(text)![1]);
    const content = text.slice(
      text.indexOf('stream\n') + 'stream\n'.length,
      text.indexOf('\nendstream'),
    );

    expect(Buffer.byteLength(content, 'latin1')).toBe(declared);
  });

  it('prints the figures and the reason behind each deduction', () => {
    const text = pdf().toString('latin1');

    expect(text).toContain('Northwind Trading');
    expect(text).toContain('PAYSLIP');
    expect(text).toContain('November 2026');
    expect(text).toContain('Sara Ali');
    expect(text).toContain('NET PAY');
    expect(text).toContain('EGP 5,600.00');
    expect(text).toContain('EGP 6,000.00');
    expect(text).toContain('Total deductions');
    expect(text).toContain('2 days × 1 day pay at EGP 200.00 a day');
    expect(text).toContain('ISSUED');
  });

  it('gives every named earning and deduction its own line', () => {
    const text = pdf().toString('latin1');

    expect(text).toContain('Housing allowance');
    expect(text).toContain('Transport allowance');
    expect(text).toContain('Social insurance');
    expect(text).toContain('5% of basic');
    expect(text).toContain('EGP 400.00');
    expect(text).toContain('EGP 300.00');
  });

  it('keeps the one allowances line on a payslip written before components', () => {
    const text = pdf({
      pay: {
        basicSalary: 6000,
        allowances: 600,
        deductions: 300,
        netSalary: 6300,
        earningLines: [],
        deductionLines: [],
      },
    }).toString('latin1');

    expect(text).toContain('Allowances');
    expect(text).toContain('+ EGP 600.00');
  });

  it('escapes the characters a PDF string treats specially', () => {
    const text = pdf({
      employee: {
        firstName: 'Sara (Jr)',
        lastName: 'Ali\\Bakr',
        position: 'Accountant',
        department: null,
        email: 'sara@test.local',
      },
    }).toString('latin1');

    expect(text).toContain('Sara \\(Jr\\) Ali\\\\Bakr');
  });

  it('writes a name the standard fonts cannot carry as a plain fallback', () => {
    const text = pdf({
      employee: {
        firstName: 'سارة',
        lastName: 'علي',
        position: 'محاسب',
        department: null,
        email: 'sara@test.local',
      },
    }).toString('latin1');

    expect(text).toContain('?');
    expect(text).not.toContain('سارة');
  });

  it('measures and narrows text without splitting a string it cannot fit', () => {
    expect(textWidth('1,000.00', 11)).toBeCloseTo(11 * (6 * 0.556 + 2 * 0.278), 2);
    expect(pdfText('café')).toBe('café');
    expect(pdfText('a\tb')).toBe('a?b');
  });
});
