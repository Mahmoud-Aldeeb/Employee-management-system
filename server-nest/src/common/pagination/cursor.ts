import { BadRequestException } from '@nestjs/common';
import mongoose from 'mongoose';
import type { MongoFilter } from './mongo-filter.js';

export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 50;

interface CursorPosition {
  sort: number;
  id: string;
}

export interface PageSlice<T> {
  rows: T[];
  nextCursor: string | null;
}

export function encodeCursor(sort: Date, id: unknown) {
  const position = { s: sort.getTime(), i: String(id) };

  return Buffer.from(JSON.stringify(position)).toString('base64url');
}

function decodeCursor(raw: string): CursorPosition {
  try {
    const value: unknown = JSON.parse(
      Buffer.from(raw, 'base64url').toString('utf8'),
    );
    const { s, i } = value as { s?: unknown; i?: unknown };

    if (
      typeof s === 'number' &&
      Number.isFinite(s) &&
      typeof i === 'string' &&
      mongoose.isObjectIdOrHexString(i)
    ) {
      return { sort: s, id: i };
    }
  } catch {
    throw new BadRequestException('Invalid cursor');
  }

  throw new BadRequestException('Invalid cursor');
}

export function cursorClause(
  field: string,
  raw: string | undefined,
): MongoFilter | null {
  if (!raw) return null;

  const { sort, id } = decodeCursor(raw);
  const at = new Date(sort);

  return {
    $or: [
      { [field]: { $lt: at } },
      { [field]: at, _id: { $lt: new mongoose.Types.ObjectId(id) } },
    ],
  };
}

export function pageSort(field: string) {
  return { [field]: -1, _id: -1 } as Record<string, -1>;
}

export function createdAtOf(row: object) {
  return (row as { createdAt: Date }).createdAt;
}

export function slicePage<T extends { _id: unknown }>(
  rows: T[],
  limit: number,
  sortValue: (row: T) => Date,
): PageSlice<T> {
  if (rows.length <= limit) return { rows, nextCursor: null };

  const kept = rows.slice(0, limit);
  const last = kept[kept.length - 1];

  return { rows: kept, nextCursor: encodeCursor(sortValue(last), last._id) };
}
