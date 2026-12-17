import { describe, expect, it } from 'vitest';
import { buildXlsx, zipEntries } from '../src/payroll/xlsx.js';
import {
  readXlsxSheet,
  SheetFormatError,
} from '../src/employees/import/xlsx-reader.js';

/** A workbook as Excel writes one, so the reader meets the real shapes. */
function workbook(parts: Record<string, string>) {
  return zipEntries(
    Object.entries(parts).map(([name, data]) => ({
      name,
      data: Buffer.from(data, 'utf8'),
    })),
  );
}

const WORKBOOK = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Staff" sheetId="1" r:id="rId1"/></sheets></workbook>`;

const RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/></Relationships>`;

const SHARED = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="3" uniqueCount="3"><si><t>First name</t></si><si><r><t>Mona</t></r><r><t> Hassan</t></r></si><si><t>Finance &amp; Ops</t></si></sst>`;

describe('readXlsxSheet', () => {
  it('reads the strings, numbers and empty cells of a sheet', () => {
    const sheet = workbook({
      'xl/workbook.xml': WORKBOOK,
      'xl/_rels/workbook.xml.rels': RELS,
      'xl/sharedStrings.xml': SHARED,
      'xl/worksheets/sheet1.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>2</v></c></row><row r="2"><c r="A2" t="s"><v>1</v></c><c r="C2"><v>5000</v></c></row></sheetData></worksheet>`,
    });

    const rows = readXlsxSheet(sheet);

    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ rowNumber: 1 });
    expect(rows[0].cells.map((cell) => cell.text)).toEqual([
      'First name',
      'Finance & Ops',
    ]);
    expect(rows[1].cells[0].text).toBe('Mona Hassan');
    expect(rows[1].cells[1].text).toBe('');
    expect(rows[1].cells[2]).toEqual({ text: '5000', number: 5000 });
  });

  it('turns a date-formatted number into a day', () => {
    const sheet = workbook({
      'xl/workbook.xml': WORKBOOK,
      'xl/_rels/workbook.xml.rels': RELS,
      'xl/styles.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cellXfs count="2"><xf numFmtId="0"/><xf numFmtId="14" applyNumberFormat="1"/></cellXfs></styleSheet>`,
      'xl/worksheets/sheet1.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" s="1"><v>46037</v></c><c r="B1"><v>46037</v></c></row></sheetData></worksheet>`,
    });

    const [row] = readXlsxSheet(sheet);

    expect(row.cells[0]).toEqual({ text: '2026-01-15', date: '2026-01-15', number: 46037 });
    expect(row.cells[1]).toEqual({ text: '46037', number: 46037 });
  });

  it('reads a date format the workbook defines itself', () => {
    const sheet = workbook({
      'xl/workbook.xml': WORKBOOK,
      'xl/_rels/workbook.xml.rels': RELS,
      'xl/styles.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/></numFmts><cellXfs count="2"><xf numFmtId="0"/><xf numFmtId="164" applyNumberFormat="1"/></cellXfs></styleSheet>`,
      'xl/worksheets/sheet1.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" s="1"><v>46037</v></c><c r="B1" s="0"><v>12</v></c></row></sheetData></worksheet>`,
    });

    const [row] = readXlsxSheet(sheet);

    expect(row.cells[0].date).toBe('2026-01-15');
    expect(row.cells[1].date).toBeUndefined();
  });

  it('reads a sheet the app writes itself', () => {
    const sheet = buildXlsx({
      name: 'Employees',
      rows: [
        { bold: true, cells: [{ value: 'First name' }, { value: 'Phone' }] },
        { cells: [{ value: 'Mona' }, { value: '01000000000' }] },
      ],
    });

    const rows = readXlsxSheet(sheet);

    expect(rows.map((row) => row.cells.map((cell) => cell.text))).toEqual([
      ['First name', 'Phone'],
      ['Mona', '01000000000'],
    ]);
  });

  it('refuses a file that is not a workbook', () => {
    expect(() => readXlsxSheet(Buffer.from('not a zip at all'))).toThrow(
      SheetFormatError,
    );
  });
});
