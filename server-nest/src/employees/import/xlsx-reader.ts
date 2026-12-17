import { inflateRawSync } from 'zlib';

/**
 * Reads the first sheet of an .xlsx workbook. A workbook is a zip of XML parts,
 * and the app already writes its own spreadsheets without a dependency, so
 * reading one back needs nothing beyond what Node ships.
 */

export interface SheetCell {
  /** What the cell shows, as a person would read it. */
  text: string;
  /** The value, when the cell holds a number. */
  number?: number;
  /** The day, when the cell holds a date, as `yyyy-mm-dd`. */
  date?: string;
}

export interface SheetRow {
  rowNumber: number;
  cells: SheetCell[];
}

/** A file that is not a workbook this reader understands. */
export class SheetFormatError extends Error {}

const CENTRAL_FILE = 0x02014b50;
const END_OF_DIRECTORY = 0x06054b50;
const END_RECORD_BYTES = 22;
const MAX_COMMENT_BYTES = 65_535;
const EXCEL_EPOCH_MS = Date.UTC(1899, 11, 30);
const DAY_MS = 86_400_000;

/** The built-in number formats Excel gives a date: d/m/y in every order. */
const BUILT_IN_DATE_FORMATS = new Set([14, 15, 16, 17, 22]);

function attribute(attributes: string, name: string) {
  return attributes.match(new RegExp(`(?:^|\\s)${name}="([^"]*)"`))?.[1];
}

function decodeXml(text: string) {
  return text.replace(
    /&(#[0-9]+|#x[0-9a-fA-F]+|amp|lt|gt|quot|apos);/g,
    (whole, entity: string) => {
      if (entity === 'amp') return '&';
      if (entity === 'lt') return '<';
      if (entity === 'gt') return '>';
      if (entity === 'quot') return '"';
      if (entity === 'apos') return "'";
      if (entity.startsWith('#x')) {
        return String.fromCodePoint(Number.parseInt(entity.slice(2), 16));
      }
      return String.fromCodePoint(Number.parseInt(entity.slice(1), 10));
    },
  ).replace(/\r\n/g, '\n');
}

/** Every `<t>` inside a string item, which is how Excel splits a rich string. */
function stringItemText(xml: string) {
  return [...xml.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)]
    .map((match) => decodeXml(match[1]))
    .join('');
}

function sharedStrings(xml: string | undefined) {
  if (!xml) return [];
  const flat = xml.replace(/<si\s*\/>/g, '<si></si>');
  return [...flat.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)].map((match) =>
    stringItemText(match[1]),
  );
}

/** `dd/mm/yyyy` and friends, once the quoted literals are out of the way. */
function looksLikeDate(formatCode: string) {
  const cleaned = formatCode
    .replace(/"[^"]*"/g, '')
    .replace(/\[[^\]]*\]/g, '')
    .replace(/\\./g, '');
  return /[yd]/i.test(cleaned);
}

/** The cell styles that render their number as a date. */
function dateStyles(styles: string | undefined) {
  const formats = new Set(BUILT_IN_DATE_FORMATS);
  for (const match of (styles ?? '').matchAll(/<numFmt\b[^>]*>/g)) {
    const id = attribute(match[0], 'numFmtId');
    const code = attribute(match[0], 'formatCode');
    if (id && code && looksLikeDate(decodeXml(code))) {
      formats.add(Number(id));
    }
  }

  const block = styles?.match(/<cellXfs\b[^>]*>([\s\S]*?)<\/cellXfs>/)?.[1] ?? '';
  const dates = new Set<number>();
  [...block.matchAll(/<xf\b[^>]*>/g)].forEach((match, index) => {
    const id = Number(attribute(match[0], 'numFmtId') ?? '0');
    if (formats.has(id)) dates.add(index);
  });
  return dates;
}

/** Excel counts days from 30 Dec 1899; a day here is a day, not a moment. */
function serialDay(serial: number) {
  return new Date(EXCEL_EPOCH_MS + Math.round(serial * DAY_MS))
    .toISOString()
    .slice(0, 10);
}

function unzip(bytes: Buffer) {
  const lowest = Math.max(0, bytes.length - END_RECORD_BYTES - MAX_COMMENT_BYTES);
  let end = -1;
  for (let offset = bytes.length - END_RECORD_BYTES; offset >= lowest; offset -= 1) {
    if (bytes.readUInt32LE(offset) === END_OF_DIRECTORY) {
      end = offset;
      break;
    }
  }
  if (end < 0) throw new SheetFormatError('The file is not a zip archive');

  const count = bytes.readUInt16LE(end + 10);
  let cursor = bytes.readUInt32LE(end + 16);
  const files = new Map<string, Buffer>();

  for (let index = 0; index < count; index += 1) {
    if (
      cursor + 46 > bytes.length ||
      bytes.readUInt32LE(cursor) !== CENTRAL_FILE
    ) {
      throw new SheetFormatError('The file is not a zip archive');
    }
    const method = bytes.readUInt16LE(cursor + 10);
    const compressedSize = bytes.readUInt32LE(cursor + 20);
    const nameLength = bytes.readUInt16LE(cursor + 28);
    const extraLength = bytes.readUInt16LE(cursor + 30);
    const commentLength = bytes.readUInt16LE(cursor + 32);
    const localOffset = bytes.readUInt32LE(cursor + 42);
    const name = bytes.toString(
      'utf8',
      cursor + 46,
      cursor + 46 + nameLength,
    );

    const localNameLength = bytes.readUInt16LE(localOffset + 26);
    const localExtraLength = bytes.readUInt16LE(localOffset + 28);
    const start = localOffset + 30 + localNameLength + localExtraLength;
    const raw = bytes.subarray(start, start + compressedSize);

    try {
      files.set(
        name,
        method === 0 ? Buffer.from(raw) : inflateRawSync(raw),
      );
    } catch {
      throw new SheetFormatError(`The workbook part "${name}" is damaged`);
    }

    cursor += 46 + nameLength + extraLength + commentLength;
  }

  return files;
}

/** The part that holds the first sheet, wherever the workbook points. */
function firstSheetPath(files: Map<string, Buffer>) {
  const workbook = files.get('xl/workbook.xml')?.toString('utf8');
  const rels = files.get('xl/_rels/workbook.xml.rels')?.toString('utf8');
  const sheet = workbook?.match(/<sheet\b[^>]*>/)?.[0];
  const id = sheet ? attribute(sheet, 'r:id') : undefined;
  const relationship = id
    ? rels?.match(/<Relationship\b[^>]*>/g)?.find((tag) => attribute(tag, 'Id') === id)
    : undefined;
  const target = relationship ? attribute(relationship, 'Target') : undefined;

  if (!target) return 'xl/worksheets/sheet1.xml';
  if (target.startsWith('/')) return target.slice(1);
  return `xl/${target.replace(/^\.\//, '')}`;
}

function columnIndex(reference: string) {
  const letters = reference.match(/^[A-Za-z]+/)?.[0];
  if (!letters) return -1;

  let index = 0;
  for (const letter of letters.toUpperCase()) {
    index = index * 26 + (letter.charCodeAt(0) - 64);
  }
  return index - 1;
}

function readCell(
  attributes: string,
  body: string | undefined,
  strings: string[],
  dates: Set<number>,
): SheetCell {
  const type = attribute(attributes, 't');
  const style = Number(attribute(attributes, 's') ?? '0');
  const raw = body?.match(/<v\b[^>]*>([\s\S]*?)<\/v>/)?.[1] ?? '';
  const value = decodeXml(raw);

  if (type === 's') return { text: strings[Number(value)] ?? '' };
  if (type === 'inlineStr') return { text: body ? stringItemText(body) : '' };
  if (type === 'str') return { text: value };
  if (type === 'b') return { text: value === '1' ? 'TRUE' : 'FALSE' };
  if (type === 'e') return { text: value };
  if (type === 'd') return { text: value.slice(0, 10), date: value.slice(0, 10) };
  if (value === '') return { text: '' };

  const number = Number(value);
  if (!Number.isFinite(number)) return { text: value };
  if (dates.has(style)) {
    const date = serialDay(number);
    return { text: date, date, number };
  }
  return { text: value, number };
}

export function readXlsxSheet(bytes: Buffer): SheetRow[] {
  const files = unzip(bytes);
  const sheet = files.get(firstSheetPath(files))?.toString('utf8');
  if (!sheet) throw new SheetFormatError('The workbook has no sheet to read');

  const strings = sharedStrings(files.get('xl/sharedStrings.xml')?.toString('utf8'));
  const dates = dateStyles(files.get('xl/styles.xml')?.toString('utf8'));
  const rows: SheetRow[] = [];

  for (const match of sheet.matchAll(/<row\b([^>]*)>([\s\S]*?)<\/row>/g)) {
    const rowNumber = Number(attribute(match[1], 'r') ?? rows.length + 1);
    const cells: SheetCell[] = [];

    for (const cell of match[2].matchAll(
      /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g,
    )) {
      const index = columnIndex(attribute(cell[1], 'r') ?? '');
      if (index < 0) continue;
      while (cells.length < index) cells.push({ text: '' });
      cells[index] = readCell(cell[1], cell[2], strings, dates);
    }

    rows.push({ rowNumber, cells });
  }

  return rows;
}
