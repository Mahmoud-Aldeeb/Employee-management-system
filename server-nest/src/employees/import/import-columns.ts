import { buildXlsx } from '../../payroll/xlsx.js';

/** The columns the sheet may carry, and what each one fills. */
export type ImportField =
  | 'firstName'
  | 'lastName'
  | 'email'
  | 'phone'
  | 'position'
  | 'department'
  | 'staffNumber'
  | 'joinDate'
  | 'basicSalary'
  | 'managerEmail';

export interface ImportColumn {
  field: ImportField;
  header: string;
  required: boolean;
  /** Column width in characters, for the template. */
  width: number;
  /** Other spellings a sheet may use for this column. */
  aliases: string[];
}

export const IMPORT_COLUMNS: readonly ImportColumn[] = [
  {
    field: 'firstName',
    header: 'First name',
    required: true,
    width: 18,
    aliases: ['first', 'given name', 'name'],
  },
  {
    field: 'lastName',
    header: 'Last name',
    required: true,
    width: 18,
    aliases: ['last', 'surname', 'family name'],
  },
  {
    field: 'email',
    header: 'Work email',
    required: true,
    width: 32,
    aliases: ['email', 'e-mail', 'email address'],
  },
  {
    field: 'phone',
    header: 'Phone',
    required: true,
    width: 16,
    aliases: ['phone number', 'mobile', 'mobile number', 'telephone'],
  },
  {
    field: 'staffNumber',
    header: 'Staff number',
    required: false,
    width: 16,
    aliases: ['staff no', 'employee number', 'employee no', 'staff id'],
  },
  {
    field: 'position',
    header: 'Position',
    required: true,
    width: 24,
    aliases: ['job title', 'title', 'role'],
  },
  {
    field: 'department',
    header: 'Department',
    required: false,
    width: 18,
    aliases: ['dept', 'team'],
  },
  {
    field: 'joinDate',
    header: 'Join date',
    required: true,
    width: 14,
    aliases: ['start date', 'joining date', 'hire date', 'hired on'],
  },
  {
    field: 'basicSalary',
    header: 'Basic salary',
    required: false,
    width: 14,
    aliases: ['salary', 'basic', 'basic pay'],
  },
  {
    field: 'managerEmail',
    header: 'Manager email',
    required: false,
    width: 32,
    aliases: ['manager', 'direct manager', 'reports to'],
  },
];

export const REQUIRED_HEADERS = IMPORT_COLUMNS.filter(
  (column) => column.required,
).map((column) => column.header);

export function importTemplateFileName() {
  return 'employee-import-template.xlsx';
}

/**
 * The sheet to fill in: the headers only. An example row would be imported by
 * anyone who forgets to delete it, so the example lives on the import screen.
 */
export function buildImportTemplate() {
  return buildXlsx({
    name: 'Employees',
    rows: [
      {
        bold: true,
        cells: IMPORT_COLUMNS.map((column) => ({ value: column.header })),
      },
    ],
    widths: IMPORT_COLUMNS.map((column) => column.width),
  });
}

function tidy(text: string) {
  return text.toLowerCase().replace(/[^a-z0-9]/g, '');
}

/** Which column a header cell names, or null for a column the import ignores. */
export function matchHeader(text: string): ImportField | null {
  const wanted = tidy(text);
  if (!wanted) return null;

  for (const column of IMPORT_COLUMNS) {
    if (
      tidy(column.header) === wanted ||
      column.aliases.some((alias) => tidy(alias) === wanted)
    ) {
      return column.field;
    }
  }
  return null;
}
