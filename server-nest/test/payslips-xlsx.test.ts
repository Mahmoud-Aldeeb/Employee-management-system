import { describe, expect, it } from 'vitest';
import {
  buildPayslipsSheet,
  payslipsFileName,
  type PayslipSheetRow,
} from '../src/payslips/payslips-sheet.js';
import { readZipEntries } from './utils/zip.js';

const row = (overrides: Partial<PayslipSheetRow> = {}): PayslipSheetRow => ({
  employee: { firstName: 'Sara', lastName: 'Ali' },
  month: 11,
  year: 2026,
  basicSalary: 5000,
  allowances: 500,
  deductions: 200,
  netSalary: 5300,
  ...overrides,
});

function parts(rows: PayslipSheetRow[] = [row()]) {
  return readZipEntries(buildPayslipsSheet(rows));
}

function sheetOf(rows: PayslipSheetRow[] = [row()]) {
  return parts(rows).get('xl/worksheets/sheet1.xml')!.toString();
}

describe('payslip list spreadsheet', () => {
  it('writes the parts a spreadsheet reader expects', () => {
    expect([...parts().keys()].sort()).toEqual([
      '[Content_Types].xml',
      '_rels/.rels',
      'xl/_rels/workbook.xml.rels',
      'xl/styles.xml',
      'xl/workbook.xml',
      'xl/worksheets/sheet1.xml',
    ]);
    expect(parts().get('xl/workbook.xml')!.toString()).toContain(
      'name="Payslips"',
    );
  });

  it('puts a bold header row and one row per payslip', () => {
    const xml = sheetOf([row(), row({ employee: { firstName: 'Omar', lastName: 'Hassan' } })]);

    for (const header of [
      'Employee First Name',
      'Employee Last Name',
      'Month',
      'Year',
      'Basic Salary',
      'Allowances',
      'Deductions',
      'Net Salary',
    ]) {
      expect(xml).toContain(`>${header}<`);
    }

    // Bold header: style 1 on the first row's first cell.
    expect(xml).toContain('<c r="A1" s="1" t="inlineStr">');
    expect(xml).toContain('Sara');
    expect(xml).toContain('Omar');
    expect(xml.match(/<row r="/g)).toHaveLength(3);
  });

  it('writes the amounts and the period as numbers, not text', () => {
    const xml = sheetOf();

    expect(xml).toContain('<c r="D2"><v>11</v></c>');
    expect(xml).toContain('<c r="E2"><v>2026</v></c>');
    // Money cells carry the two-decimal number format: style 2.
    expect(xml).toContain('<c r="F2" s="2"><v>5000</v></c>');
    expect(xml).toContain('<c r="G2" s="2"><v>500</v></c>');
    expect(xml).toContain('<c r="H2" s="2"><v>200</v></c>');
    expect(xml).toContain('<c r="I2" s="2"><v>5300</v></c>');
  });

  it('gives every column a width', () => {
    const xml = sheetOf();

    expect(xml.match(/customWidth="1"/g)).toHaveLength(9);
    // The staff number comes first, then the name columns.
    expect(xml).toContain('<col min="1" max="1" width="16"');
    expect(xml).toContain('<col min="2" max="2" width="22"');
  });

  it('escapes a name the XML would refuse', () => {
    const xml = sheetOf([row({ employee: { firstName: 'Sara & <Ali>', lastName: 'Test' } })]);

    expect(xml).toContain('Sara &amp; &lt;Ali&gt;');
  });

  it('writes the header alone when there is nothing to export', () => {
    const xml = sheetOf([]);

    expect(xml).toContain('>Employee First Name<');
    expect(xml.match(/<row r="/g)).toHaveLength(1);
  });

  it('leaves the names empty for a payslip whose employee is gone', () => {
    const xml = sheetOf([row({ employee: null })]);

    const start = xml.indexOf('<row r="2"');
    const secondRow = xml.slice(start, xml.indexOf('</row>', start));

    expect(secondRow).not.toContain('Sara');
    expect(secondRow).toContain('<c r="F2" s="2"><v>5000</v></c>');
  });

  it('names the file after the day it was exported', () => {
    expect(payslipsFileName(new Date('2026-12-14T21:41:00.000Z'))).toBe(
      'payslips-2026-12-14.xlsx',
    );
  });
});
