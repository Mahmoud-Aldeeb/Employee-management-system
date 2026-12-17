import { describe, expect, it } from 'vitest';
import { IMPORT_COLUMNS } from '../src/employees/import/import-columns.js';
import {
  ImportSheetError,
  parseSheet,
  validateRows,
  type ImportContext,
} from '../src/employees/import/import-rules.js';
import type { SheetRow } from '../src/employees/import/xlsx-reader.js';

const HEADERS = IMPORT_COLUMNS.map((column) => column.header);

function sheet(rows: string[][], headers: string[] = HEADERS): SheetRow[] {
  return [headers, ...rows].map((cells, index) => ({
    rowNumber: index + 1,
    cells: cells.map((text) => ({ text })),
  }));
}

function row(
  overrides: Partial<Record<string, string>> = {},
  headers: string[] = HEADERS,
): string[] {
  const base: Record<string, string> = {
    'First name': 'Mona',
    'Last name': 'Hassan',
    'Work email': 'mona@test.local',
    Phone: '01000000000',
    Position: 'Developer',
    Department: 'Engineering',
    'Join date': '2026-01-15',
    'Basic salary': '5000',
    'Manager email': '',
  };
  return headers.map((header) => overrides[header] ?? base[header] ?? '');
}

const context = (overrides: Partial<ImportContext> = {}): ImportContext => ({
  departments: ['Engineering', 'Finance'],
  defaultDepartment: 'Engineering',
  takenEmails: new Set(),
  managers: new Map(),
  links: new Map(),
  ...overrides,
});

describe('parseSheet', () => {
  it('reads the columns by their names, in any order', () => {
    const headers = ['Work email', 'First name', 'Last name', 'Phone', 'Position', 'Join date'];
    const parsed = parseSheet(
      sheet([row({ 'Work email': 'mona@test.local' }, headers)], headers),
    );

    expect(parsed.missing).toEqual([]);
    expect(parsed.rows[0].values).toMatchObject({
      firstName: 'Mona',
      lastName: 'Hassan',
      email: 'mona@test.local',
      phone: '01000000000',
      joinDate: '2026-01-15',
    });
  });

  it('names the required columns a sheet is missing', () => {
    const headers = ['First name', 'Last name', 'Work email'];
    const parsed = parseSheet(sheet([['Mona', 'Hassan', 'mona@test.local']], headers));

    expect(parsed.missing).toEqual(['Phone', 'Position', 'Join date']);
  });

  it('keeps the columns it does not read, and says so', () => {
    const headers = [...HEADERS, 'Nickname'];
    const parsed = parseSheet(sheet([row({ Nickname: 'Mona' }, headers)], headers));

    expect(parsed.ignored).toEqual(['Nickname']);
    expect(parsed.rows[0].errors).toEqual([]);
  });

  it('reports what is wrong with a row', () => {
    const parsed = parseSheet(
      sheet([
        row({
          'First name': '',
          'Work email': 'not-an-email',
          'Join date': 'yesterday',
          'Basic salary': 'a lot',
        }),
      ]),
    );

    expect(parsed.rows[0].errors).toEqual([
      'First name is required',
      '"not-an-email" is not an email address',
      '"yesterday" is not a date. Use YYYY-MM-DD.',
      '"a lot" is not a basic salary',
    ]);
  });

  it('reads the dates and phones a person actually types', () => {
    const parsed = parseSheet(
      sheet([
        row({ 'Join date': '15/01/2026', Phone: '0100 000 0000', 'Basic salary': '5,000.50' }),
        row({ 'Work email': 'omar@test.local', 'Join date': '1/3/2026', Phone: '1000000000' }),
      ]),
    );

    expect(parsed.rows[0].values).toMatchObject({
      joinDate: '2026-01-15',
      phone: '01000000000',
      basicSalary: 5000.5,
    });
    expect(parsed.rows[1].values).toMatchObject({
      joinDate: '2026-03-01',
      phone: '01000000000',
    });
  });

  it('refuses the same email twice in one sheet', () => {
    const parsed = parseSheet(
      sheet([row(), row({ 'First name': 'Omar' })]),
    );

    expect(parsed.rows[1].errors).toEqual(['This email is already on row 2']);
  });

  it('skips the empty rows a sheet keeps at the bottom', () => {
    const parsed = parseSheet(sheet([row(), ['', '', '', '', '', '', '', '', '']]));

    expect(parsed.rows).toHaveLength(1);
  });

  it('refuses a sheet with two columns of the same kind', () => {
    const headers = [...HEADERS, 'Email'];

    expect(() => parseSheet(sheet([row({}, headers)], headers))).toThrow(
      ImportSheetError,
    );
  });
});

describe('validateRows', () => {
  const check = (rows: string[][], overrides: Partial<ImportContext> = {}) =>
    validateRows(parseSheet(sheet(rows)).rows, context(overrides));

  it('fills the department the company starts with when the cell is empty', () => {
    const [mona] = check([row({ Department: '' })]);

    expect(mona.values.department).toBe('Engineering');
    expect(mona.errors).toEqual([]);
  });

  it('refuses a department the settings do not have', () => {
    const [mona] = check([row({ Department: 'Marketing' })]);

    expect(mona.errors).toEqual([
      '"Marketing" is not a department. Use one of: Engineering, Finance',
    ]);
  });

  it('matches a department whatever its capitals', () => {
    const [mona] = check([row({ Department: 'finance' })]);

    expect(mona.values.department).toBe('Finance');
    expect(mona.errors).toEqual([]);
  });

  it('refuses an email that already has an account', () => {
    const [mona] = check([row()], {
      takenEmails: new Set(['mona@test.local']),
    });

    expect(mona.errors).toEqual(['This email already has an account']);
  });

  it('refuses a manager nobody employs', () => {
    const [mona] = check([row({ 'Manager email': 'ghost@test.local' })]);

    expect(mona.errors).toEqual([
      'No active employee has the email "ghost@test.local"',
    ]);
  });

  it('refuses to make an employee their own manager', () => {
    const [mona] = check([row({ 'Manager email': 'mona@test.local' })]);

    expect(mona.errors).toEqual(['An employee cannot be their own manager']);
  });

  it('accepts a manager who is another row of the same sheet', () => {
    const rows = check([
      row({ 'Work email': 'lead@test.local', 'First name': 'Sara' }),
      row({ 'Work email': 'mona@test.local', 'Manager email': 'lead@test.local' }),
    ]);

    expect(rows.flatMap((entry) => entry.errors)).toEqual([]);
  });

  it('refuses a manager who is not an employee account', () => {
    const [mona] = check([row({ 'Manager email': 'admin@test.local' })]);

    expect(mona.errors).toEqual([
      'No active employee has the email "admin@test.local"',
    ]);
  });

  it('accepts a manager already on the payroll', () => {
    const [mona] = check([row({ 'Manager email': 'sara@test.local' })], {
      managers: new Map([
        ['sara@test.local', { nodeKey: 'id:1', name: 'Sara Ali' }],
      ]),
      links: new Map([['id:1', null]]),
    });

    expect(mona.errors).toEqual([]);
  });

  it('refuses a reporting chain longer than five levels', () => {
    const links = new Map<string, string | null>([
      ['id:1', null],
      ['id:2', 'id:1'],
      ['id:3', 'id:2'],
      ['id:4', 'id:3'],
      ['id:5', 'id:4'],
    ]);

    const allowed = validateRows(
      parseSheet(sheet([row({ 'Manager email': 'five@test.local' })])).rows,
      context({
        managers: new Map([
          ['five@test.local', { nodeKey: 'id:5', name: 'Level Five' }],
        ]),
        links,
      }),
    );
    expect(allowed[0].errors).toEqual([]);

    links.set('id:6', 'id:5');
    const refused = validateRows(
      parseSheet(sheet([row({ 'Manager email': 'six@test.local' })])).rows,
      context({
        managers: new Map([
          ['six@test.local', { nodeKey: 'id:6', name: 'Level Six' }],
        ]),
        links,
      }),
    );
    expect(refused[0].errors).toEqual([
      'The reporting chain cannot be longer than 5 levels',
    ]);
  });

  it('refuses a loop between two rows of the same sheet', () => {
    const rows = check([
      row({ 'Work email': 'a@test.local', 'Manager email': 'b@test.local' }),
      row({ 'Work email': 'b@test.local', 'Manager email': 'a@test.local' }),
    ]);

    expect(rows.map((entry) => entry.errors)).toEqual([
      ['This would create a reporting loop'],
      ['This would create a reporting loop'],
    ]);
  });
});
