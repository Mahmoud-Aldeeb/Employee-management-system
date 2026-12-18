import { findDepartment } from '../../company-settings/company-settings.rules.js';
import { findHierarchyProblem, type ManagerLinks } from '../manager-hierarchy.js';
import { IMPORT_COLUMNS, matchHeader, type ImportField } from './import-columns.js';
import type { SheetCell, SheetRow } from './xlsx-reader.js';

/** One employee as the sheet describes them, already tidied. */
export interface ImportValues {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  position: string;
  department: string;
  /** `yyyy-mm-dd` */
  joinDate: string;
  basicSalary: number;
  managerEmail: string;
  /** What the sheet typed, empty when the importer should give the next one. */
  staffNumber: string;
}

export interface ImportRow {
  rowNumber: number;
  values: ImportValues;
  errors: string[];
}

/** A manager who is already on the payroll. */
export interface ImportManager {
  nodeKey: string;
  name: string;
}

/** Everything a row is checked against: the company, the payroll, the file. */
export interface ImportContext {
  departments: string[];
  defaultDepartment: string;
  takenEmails: Set<string>;
  takenStaffNumbers: Set<string>;
  managers: Map<string, ImportManager>;
  links: ManagerLinks;
}

export interface ParsedSheet {
  rows: ImportRow[];
  missing: string[];
  ignored: string[];
}

/** A sheet this importer refuses as a whole, such as one with two email columns. */
export class ImportSheetError extends Error {}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ISO_DAY = /^(\d{4})-(\d{2})-(\d{2})$/;
const DAY_FIRST = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/;
const EXCEL_SERIAL_FROM = 20_000;
const EXCEL_SERIAL_TO = 80_000;

function isoDay(year: number, month: number, day: number) {
  const date = new Date(Date.UTC(year, month - 1, day));
  const real =
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day;
  return real ? date.toISOString().slice(0, 10) : null;
}

function serialDay(serial: number) {
  return new Date(Date.UTC(1899, 11, 30) + Math.round(serial) * 86_400_000)
    .toISOString()
    .slice(0, 10);
}

/** A day typed into the sheet: a real date cell, `2026-01-15`, or `15/01/2026`. */
function readDay(cell: SheetCell | undefined) {
  if (!cell) return null;
  if (cell.date) return cell.date;

  const text = cell.text.trim();
  if (!text) return null;

  const iso = text.match(ISO_DAY);
  if (iso) return isoDay(Number(iso[1]), Number(iso[2]), Number(iso[3]));

  const dayFirst = text.match(DAY_FIRST);
  if (dayFirst) {
    return isoDay(Number(dayFirst[3]), Number(dayFirst[2]), Number(dayFirst[1]));
  }

  if (
    cell.number !== undefined &&
    cell.number >= EXCEL_SERIAL_FROM &&
    cell.number <= EXCEL_SERIAL_TO
  ) {
    return serialDay(cell.number);
  }
  return null;
}

/**
 * A phone number as stored: digits only, and the leading zero Excel drops when
 * a number is typed into a cell.
 */
function readPhone(text: string) {
  const digits = text.replace(/[\s()\u00a0-]/g, '');
  const local = /^1\d{9}$/.test(digits) ? `0${digits}` : digits;
  return /^\+?\d{7,15}$/.test(local) ? local : null;
}

function readSalary(text: string, number: number | undefined) {
  const cleaned = text.replace(/[, \u00a0]/g, '');
  if (!cleaned) return number ?? 0;

  const value = Number(cleaned);
  return Number.isFinite(value) && value >= 0 ? value : null;
}

function readRow(
  row: SheetRow,
  columns: Map<ImportField, number>,
  seen: Map<string, number>,
): ImportRow {
  const errors: string[] = [];
  const cell = (field: ImportField) => {
    const index = columns.get(field);
    return index === undefined ? undefined : row.cells[index];
  };
  const text = (field: ImportField) => cell(field)?.text.trim() ?? '';
  const required = (field: ImportField, label: string) => {
    const value = text(field);
    if (!value) errors.push(`${label} is required`);
    return value;
  };

  const firstName = required('firstName', 'First name');
  const lastName = required('lastName', 'Last name');
  const position = required('position', 'Position');

  const email = text('email').toLowerCase();
  if (!email) {
    errors.push('Work email is required');
  } else if (!EMAIL.test(email)) {
    errors.push(`"${email}" is not an email address`);
  } else if (seen.has(email)) {
    errors.push(`This email is already on row ${seen.get(email)}`);
  } else {
    seen.set(email, row.rowNumber);
  }

  const phoneText = text('phone');
  const phone = readPhone(phoneText);
  if (!phoneText) {
    errors.push('Phone is required');
  } else if (!phone) {
    errors.push(`"${phoneText}" is not a phone number`);
  }

  const joinDate = readDay(cell('joinDate'));
  if (!joinDate) {
    errors.push(
      text('joinDate')
        ? `"${text('joinDate')}" is not a date. Use YYYY-MM-DD.`
        : 'Join date is required',
    );
  }

  const salaryText = text('basicSalary');
  const basicSalary = readSalary(salaryText, cell('basicSalary')?.number);
  if (basicSalary === null) {
    errors.push(`"${salaryText}" is not a basic salary`);
  }

  return {
    rowNumber: row.rowNumber,
    values: {
      firstName,
      lastName,
      email,
      phone: phone ?? phoneText,
      position,
      department: text('department'),
      joinDate: joinDate ?? '',
      basicSalary: basicSalary ?? 0,
      managerEmail: text('managerEmail').toLowerCase(),
      staffNumber: text('staffNumber'),
    },
    errors,
  };
}

/**
 * The rows of a sheet, with the problems each row has on its own: a missing
 * name, an email that is not one, a date nobody can read. Anything that needs
 * the rest of the company waits for `validateRows`.
 */
export function parseSheet(sheet: SheetRow[]): ParsedSheet {
  const header = sheet.find((row) =>
    row.cells.some((cell) => cell.text.trim() !== ''),
  );
  if (!header) {
    return {
      rows: [],
      missing: IMPORT_COLUMNS.filter((column) => column.required).map(
        (column) => column.header,
      ),
      ignored: [],
    };
  }

  const columns = new Map<ImportField, number>();
  const ignored: string[] = [];
  header.cells.forEach((cell, index) => {
    const text = cell.text.trim();
    if (!text) return;

    const field = matchHeader(text);
    if (!field) {
      ignored.push(text);
      return;
    }
    if (columns.has(field)) {
      throw new ImportSheetError(`The sheet has two "${text}" columns`);
    }
    columns.set(field, index);
  });

  const missing = IMPORT_COLUMNS.filter(
    (column) => column.required && !columns.has(column.field),
  ).map((column) => column.header);

  const seen = new Map<string, number>();
  const rows: ImportRow[] = [];
  for (const row of sheet) {
    if (row.rowNumber <= header.rowNumber) continue;
    if (row.cells.every((cell) => cell.text.trim() === '')) continue;
    rows.push(readRow(row, columns, seen));
  }

  return { rows, missing, ignored };
}

function managerNodeKey(
  email: string,
  byEmail: Map<string, ImportRow>,
  context: ImportContext,
) {
  if (!email) return null;
  if (byEmail.has(email)) return `row:${email}`;
  return context.managers.get(email)?.nodeKey ?? null;
}

/**
 * The problems that only show against the rest of the company: an email that
 * already has an account, a department the settings do not have, a manager
 * nobody employs, a reporting chain that would loop or grow too deep.
 */
export function validateRows(rows: ImportRow[], context: ImportContext) {
  const validated = rows.map((row) => ({
    rowNumber: row.rowNumber,
    values: { ...row.values },
    errors: [...row.errors],
  }));
  const byEmail = new Map(
    validated
      .filter((row) => row.values.email && !row.errors.length)
      .map((row) => [row.values.email, row]),
  );
  const byStaffNumber = new Map<string, ImportRow>();

  for (const row of validated) {
    if (row.errors.length) continue;
    const { values } = row;

    if (context.takenEmails.has(values.email)) {
      row.errors.push('This email already has an account');
    }

    if (values.staffNumber) {
      const key = values.staffNumber.toUpperCase();
      const earlier = byStaffNumber.get(key);
      if (earlier) {
        row.errors.push(
          `This staff number is already on row ${earlier.rowNumber}`,
        );
      } else if (context.takenStaffNumbers.has(key)) {
        row.errors.push(`The staff number "${values.staffNumber}" is taken`);
      } else {
        byStaffNumber.set(key, row);
      }
    }

    if (values.department) {
      const department = findDepartment(context.departments, values.department);
      if (department) values.department = department;
      else {
        row.errors.push(
          `"${values.department}" is not a department. Use one of: ${context.departments.join(', ')}`,
        );
      }
    } else {
      values.department = context.defaultDepartment;
    }

    if (values.managerEmail === values.email) {
      row.errors.push('An employee cannot be their own manager');
    } else if (
      values.managerEmail &&
      !byEmail.has(values.managerEmail) &&
      !context.managers.has(values.managerEmail)
    ) {
      row.errors.push(
        `No active employee has the email "${values.managerEmail}"`,
      );
    }
  }

  // The reporting chains of the file as it would be after the import, on top of
  // the ones already on the payroll.
  const links = new Map(context.links);
  for (const row of validated) {
    if (!row.values.email) continue;
    links.set(
      `row:${row.values.email}`,
      managerNodeKey(row.values.managerEmail, byEmail, context),
    );
  }

  for (const row of validated) {
    if (row.errors.length || !row.values.managerEmail) continue;
    const manager = managerNodeKey(row.values.managerEmail, byEmail, context);
    if (!manager) continue;

    const problem = findHierarchyProblem(
      links,
      `row:${row.values.email}`,
      manager,
    );
    if (problem) row.errors.push(problem);
  }

  return validated;
}
