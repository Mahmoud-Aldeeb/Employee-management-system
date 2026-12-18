import { formatMoney, type PayslipLine } from '../payroll/payroll-rules.js';

/**
 * The PDF an employee keeps. It is written here rather than printed from the
 * browser so the file a payroll run sends is the same file every time, with no
 * browser in the loop.
 *
 * The page uses the two standard Helvetica faces, which every reader has, so
 * the file carries no fonts of its own. Those faces cover Latin-1 only: a name
 * outside it is written as `?` rather than as broken glyphs.
 */

export interface PayslipPdfInput {
  companyName: string;
  /** The ISO 4217 code every amount on the page is written in. */
  currency: string;
  periodName: string;
  employee: {
    firstName: string;
    lastName: string;
    /** EMP-001, empty for a record the backfill has not reached. */
    staffNumber?: string;
    position: string;
    department: string | null;
    email: string;
  };
  pay: {
    basicSalary: number;
    /** The basic for the days of the month a partial month pays for. */
    paidBasicSalary?: number;
    paidDays?: number | null;
    basisDays?: number | null;
    allowances: number;
    deductions: number;
    netSalary: number;
    /** The salary's named earning lines; empty on a payslip older than them. */
    earningLines: PayslipLine[];
    deductionLines: PayslipLine[];
  };
  generatedAt: Date;
}

const PAGE_WIDTH = 595;
const PAGE_HEIGHT = 842;
const MARGIN = 56;
const RIGHT = PAGE_WIDTH - MARGIN;
const AMOUNT_COLUMN = 200;
const AMOUNT_X = RIGHT;

type FontName = 'F1' | 'F2';

const HELVETICA_WIDTHS: Record<string, number> = {
  ' ': 278, '!': 278, '"': 355, '#': 556, $: 556, '%': 889, '&': 667,
  "'": 191, '(': 333, ')': 333, '*': 389, '+': 584, ',': 278, '-': 333,
  '.': 278, '/': 278, ':': 278, ';': 278, '<': 584, '=': 584, '>': 584,
  '?': 556, '@': 1015, A: 667, B: 667, C: 722, D: 722, E: 667, F: 611,
  G: 778, H: 722, I: 278, J: 500, K: 667, L: 556, M: 833, N: 722, O: 778,
  P: 667, Q: 778, R: 722, S: 667, T: 611, U: 722, V: 667, W: 944, X: 667,
  Y: 667, Z: 611, '[': 278, '\\': 278, ']': 278, '^': 469, _: 556,
  '`': 333, a: 556, b: 556, c: 500, d: 556, e: 556, f: 278, g: 556,
  h: 556, i: 222, j: 222, k: 500, l: 222, m: 833, n: 556, o: 556, p: 556,
  q: 556, r: 333, s: 500, t: 278, u: 556, v: 500, w: 722, x: 500, y: 500,
  z: 500, '{': 334, '|': 260, '}': 334, '~': 584,
};

const HELVETICA_BOLD_WIDTHS: Record<string, number> = {
  ' ': 278, '!': 333, '"': 474, '#': 556, $: 556, '%': 889, '&': 722,
  "'": 238, '(': 333, ')': 333, '*': 389, '+': 584, ',': 278, '-': 333,
  '.': 278, '/': 278, ':': 333, ';': 333, '<': 584, '=': 584, '>': 584,
  '?': 611, '@': 975, A: 722, B: 722, C: 722, D: 722, E: 667, F: 611,
  G: 778, H: 722, I: 278, J: 556, K: 722, L: 611, M: 833, N: 722, O: 778,
  P: 667, Q: 778, R: 722, S: 667, T: 611, U: 722, V: 667, W: 944, X: 667,
  Y: 667, Z: 611, '[': 333, '\\': 278, ']': 333, '^': 584, _: 556,
  '`': 333, a: 556, b: 611, c: 556, d: 611, e: 556, f: 333, g: 611,
  h: 611, i: 278, j: 278, k: 556, l: 278, m: 889, n: 611, o: 611, p: 611,
  q: 611, r: 389, s: 556, t: 333, u: 611, v: 556, w: 778, x: 556, y: 556,
  z: 500, '{': 389, '|': 280, '}': 389, '~': 584,
};

function glyphWidth(character: string, bold: boolean) {
  if (character >= '0' && character <= '9') return 556;
  const table = bold ? HELVETICA_BOLD_WIDTHS : HELVETICA_WIDTHS;
  return table[character] ?? 556;
}

/** How wide a string is at a size, in points. */
export function textWidth(value: string, size: number, bold = false) {
  let units = 0;
  for (const character of value) units += glyphWidth(character, bold);
  return (units / 1000) * size;
}

/** Latin-1 only, because the standard fonts carry nothing else. */
export function pdfText(value: string) {
  let out = '';
  for (const character of value) {
    const code = character.codePointAt(0) ?? 0;
    out += code >= 32 && code <= 255 ? character : '?';
  }
  return out;
}

function escapeText(value: string) {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function fit(value: string, size: number, maxWidth: number, bold = false) {
  if (textWidth(value, size, bold) <= maxWidth) return value;

  let trimmed = value;
  while (trimmed.length > 1 && textWidth(`${trimmed}…`, size, bold) > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return `${trimmed}…`;
}

function round(value: number) {
  return Math.round(value * 100) / 100;
}

class Page {
  private readonly parts: string[] = [];

  text(value: string, x: number, y: number, size: number, bold = false) {
    const font: FontName = bold ? 'F2' : 'F1';
    this.parts.push(
      `BT /${font} ${size} Tf 1 0 0 1 ${round(x)} ${round(y)} Tm (${escapeText(pdfText(value))}) Tj ET`,
    );
  }

  rightText(value: string, x: number, y: number, size: number, bold = false) {
    this.text(value, x - textWidth(pdfText(value), size, bold), y, size, bold);
  }

  color(gray: number) {
    this.parts.push(`${gray} ${gray} ${gray} rg`);
  }

  rule(x1: number, y: number, x2: number) {
    this.parts.push(
      `0.85 0.85 0.85 RG 0.7 w ${round(x1)} ${round(y)} m ${round(x2)} ${round(y)} l S`,
    );
  }

  box(x: number, y: number, width: number, height: number, gray: number) {
    this.parts.push(
      `${gray} ${gray} ${gray} rg ${round(x)} ${round(y)} ${round(width)} ${round(height)} re f`,
    );
  }

  toString() {
    return this.parts.join('\n');
  }
}

function formatDate(date: Date) {
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'Africa/Cairo',
  }).format(date);
}

function detailPair(
  page: Page,
  x: number,
  y: number,
  label: string,
  value: string,
  width: number,
) {
  page.color(0.45);
  page.text(label.toUpperCase(), x, y, 8);
  page.color(0.1);
  page.text(fit(value, 11, width), x, y - 16, 11);
}

/** Every value the page writes, in the order it writes them. */
function pageValues(input: PayslipPdfInput) {
  return [
    input.companyName,
    input.periodName,
    input.employee.firstName,
    input.employee.lastName,
    input.employee.staffNumber ?? '',
    input.employee.position,
    input.employee.department ?? '',
    input.employee.email,
    ...input.pay.earningLines.flatMap((line) => [line.label, line.detail]),
    ...input.pay.deductionLines.flatMap((line) => [line.label, line.detail]),
    formatDate(input.generatedAt),
  ];
}

/** The two standard faces carry Latin-1 only. */
function printable(character: string) {
  const code = character.codePointAt(0) ?? 0;
  return code >= 32 && code <= 255;
}

/**
 * The values the page cannot print, such as an Arabic name. The page uses the
 * standard Helvetica faces, which carry nothing outside Latin-1, so a value
 * listed here would come out as question marks. A payslip with one is printed
 * from the browser page instead, where the system fonts draw it.
 */
export function unprintableValues(input: PayslipPdfInput) {
  return pageValues(input).filter(
    (value) => value !== '' && ![...value].every(printable),
  );
}

/** Money as the page prints it, with a figure even when a stored value is not a number. */
function money(value: number | null | undefined, currency: string) {
  return formatMoney(
    typeof value === 'number' && Number.isFinite(value) ? value : 0,
    currency,
  );
}

interface TableRow {
  label: string;
  detail: string;
  amount: string;
}

/** Where a page stops taking rows, leaving room for the net pay band and the footer. */
const ROW_FLOOR = 120;
const ROW_HEIGHT = 24;

function tableHead(page: Page, y: number) {
  page.box(MARGIN, y - 6, RIGHT - MARGIN, 26, 0.96);
  page.color(0.25);
  page.text('DESCRIPTION', MARGIN + 8, y + 2, 9, true);
  page.rightText('AMOUNT', AMOUNT_X - 8, y + 2, 9, true);
  return y - 26;
}

function drawRow(page: Page, y: number, row: TableRow) {
  page.color(0.1);
  page.text(fit(row.label, 11, AMOUNT_COLUMN - 60), MARGIN + 8, y - 12, 11);

  if (row.detail) {
    const detailX = MARGIN + 8 + textWidth(row.label, 11) + 10;
    const room = AMOUNT_X - 96 - detailX;
    if (room > 40) {
      page.color(0.5);
      page.text(fit(row.detail, 8.5, room), detailX, y - 12, 8.5);
    }
  }

  page.color(0.1);
  page.rightText(row.amount, AMOUNT_X - 8, y - 12, 11);
  page.rule(MARGIN, y - 22, RIGHT);

  return y - ROW_HEIGHT;
}

/** The letterhead every page of the payslip carries. */
function letterhead(page: Page, input: PayslipPdfInput) {
  page.color(0.1);
  page.text(fit(input.companyName, 16, 320, true), MARGIN, 772, 16, true);
  page.rightText('PAYSLIP', RIGHT, 774, 22, true);
  page.color(0.45);
  page.rightText(input.periodName, RIGHT, 752, 11);
  page.rule(MARGIN, 736, RIGHT);
}

/**
 * The whole payslip. A payslip that does not fit on one page continues on the
 * next one with the letterhead and the employee repeated, so no row and no
 * amount is ever left outside the page the file carries.
 */
export function buildPayslipPdf(input: PayslipPdfInput) {
  const employee = input.employee;
  const pay = input.pay;
  const name = `${employee.firstName} ${employee.lastName}`;

  const earningRows: TableRow[] =
    pay.earningLines.length > 0
      ? pay.earningLines.map((line) => ({
          label: line.label,
          detail: line.detail,
          amount: `+ ${money(line.amount, input.currency)}`,
        }))
      : pay.allowances > 0
        ? [
            {
              label: 'Allowances',
              detail: '',
              amount: `+ ${money(pay.allowances, input.currency)}`,
            },
          ]
        : [];

  const rows: TableRow[] = [
    {
      label: 'Basic salary',
      detail:
        pay.paidDays && pay.basisDays && pay.paidDays < pay.basisDays
          ? `${pay.paidDays} of ${pay.basisDays} days at ${money((pay.paidBasicSalary ?? pay.basicSalary) / pay.paidDays, input.currency)} a day`
          : '',
      amount: money(pay.paidBasicSalary ?? pay.basicSalary, input.currency),
    },
    ...earningRows,
    ...pay.deductionLines.map((line) => ({
      label: line.label,
      detail: line.detail,
      amount: `- ${money(line.amount, input.currency)}`,
    })),
    {
      label: 'Total deductions',
      detail: '',
      amount: `- ${money(pay.deductions, input.currency)}`,
    },
  ];

  const pages: Page[] = [];
  const first = new Page();
  letterhead(first, input);
  detailPair(first, MARGIN, 700, 'Employee', name, 220);
  detailPair(first, 330, 700, 'Period', input.periodName, 210);
  detailPair(first, MARGIN, 656, 'Staff number', employee.staffNumber ?? '—', 220);
  detailPair(first, 330, 656, 'Position', employee.position, 210);
  detailPair(first, MARGIN, 612, 'Department', employee.department ?? '—', 220);
  detailPair(first, 330, 612, 'Email', employee.email, 210);
  detailPair(first, MARGIN, 568, 'Issued', formatDate(input.generatedAt), 220);
  let page = first;
  let y = tableHead(page, 520);
  pages.push(page);

  const continueOnNewPage = () => {
    page = new Page();
    letterhead(page, input);
    detailPair(page, MARGIN, 700, 'Employee', name, 220);
    detailPair(page, 330, 700, 'Period', input.periodName, 210);
    y = tableHead(page, 620);
    pages.push(page);
  };

  for (const row of rows) {
    if (y - ROW_HEIGHT < ROW_FLOOR) continueOnNewPage();
    y = drawRow(page, y, row);
  }

  // The net pay band sits below the last row, so it needs its own room.
  if (y - 40 < ROW_FLOOR) continueOnNewPage();

  y -= 6;
  page.box(MARGIN, y - 30, RIGHT - MARGIN, 34, 0.96);
  page.color(0.1);
  page.text('NET PAY', MARGIN + 8, y - 18, 12, true);
  page.rightText(money(pay.netSalary, input.currency), AMOUNT_X - 8, y - 19, 14, true);

  page.color(0.55);
  page.text(
    fit(
      `Generated on ${formatDate(input.generatedAt)} by ${input.companyName}.`,
      9,
      RIGHT - MARGIN,
    ),
    MARGIN,
    70,
    9,
  );

  return assemble(pages.map((written) => written.toString()));
}

function assemble(pageStreams: string[]) {
  const pageCount = pageStreams.length;
  const firstPageObject = 3;
  const regularFontObject = firstPageObject + pageCount * 2;
  const boldFontObject = regularFontObject + 1;

  const kids = pageStreams
    .map((_, index) => `${firstPageObject + index * 2} 0 R`)
    .join(' ');

  const objects: string[] = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Kids [${kids}] /Count ${pageCount} >>`,
  ];

  pageStreams.forEach((content, index) => {
    const contentObject = firstPageObject + index * 2 + 1;
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] /Resources << /Font << /F1 ${regularFontObject} 0 R /F2 ${boldFontObject} 0 R >> >> /Contents ${contentObject} 0 R >>`,
    );
    objects.push(
      `<< /Length ${Buffer.byteLength(content, 'latin1')} >>\nstream\n${content}\nendstream`,
    );
  });

  objects.push(
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
  );
  objects.push(
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
  );

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [];

  objects.forEach((body, index) => {
    offsets.push(Buffer.byteLength(pdf, 'latin1'));
    pdf += `${index + 1} 0 obj\n${body}\nendobj\n`;
  });

  const xrefOffset = Buffer.byteLength(pdf, 'latin1');
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) {
    pdf += `${String(offset).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return Buffer.from(pdf, 'latin1');
}
