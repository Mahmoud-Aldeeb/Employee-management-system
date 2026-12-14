import { BadRequestException } from '@nestjs/common';
import mongoose from 'mongoose';
import { describe, expect, it } from 'vitest';
import {
  createdAtOf,
  cursorClause,
  encodeCursor,
  pageSort,
  slicePage,
} from '../src/common/pagination/cursor.js';
import { allOf } from '../src/common/pagination/mongo-filter.js';
import { searchClause } from '../src/common/pagination/search.js';

const row = (minutes: number) => ({
  _id: new mongoose.Types.ObjectId(),
  createdAt: new Date(Date.UTC(2026, 11, 1, 10, minutes)),
});

const encode = (value: unknown) =>
  Buffer.from(JSON.stringify(value)).toString('base64url');

describe('slicePage', () => {
  it('keeps one page and points at the next one', () => {
    const rows = [row(30), row(20), row(10)];

    const page = slicePage(rows, 2, createdAtOf);

    expect(page.rows).toEqual(rows.slice(0, 2));
    expect(page.nextCursor).toEqual(expect.any(String));
  });

  it('has no next cursor when everything fits', () => {
    const rows = [row(20), row(10)];

    expect(slicePage(rows, 2, createdAtOf)).toEqual({ rows, nextCursor: null });
    expect(slicePage([], 2, createdAtOf)).toEqual({ rows: [], nextCursor: null });
  });

  it('hands out a cursor that asks for what comes after the last kept row', () => {
    const rows = [row(30), row(20), row(10)];
    const { nextCursor } = slicePage(rows, 2, createdAtOf);

    const clause = cursorClause('createdAt', nextCursor ?? '');

    expect(clause?.$or[0]).toEqual({ createdAt: { $lt: rows[1].createdAt } });
    expect(clause?.$or[1].createdAt).toEqual(rows[1].createdAt);
    expect(String(clause?.$or[1]._id.$lt)).toBe(String(rows[1]._id));
  });
});

describe('cursorClause', () => {
  it('asks for nothing extra on the first page', () => {
    expect(cursorClause('createdAt', undefined)).toBeNull();
    expect(cursorClause('createdAt', '')).toBeNull();
  });

  it('works for any date field', () => {
    const cursor = encodeCursor(new Date('2026-12-01T10:00:00Z'), new mongoose.Types.ObjectId());

    expect(cursorClause('date', cursor)?.$or[0]).toHaveProperty('date');
  });

  it('refuses a cursor that was not handed out', () => {
    const id = new mongoose.Types.ObjectId().toHexString();

    for (const broken of [
      'nonsense',
      encode('text'),
      encode(null),
      encode({ s: 'soon', i: id }),
      encode({ s: 1, i: 'not-an-id' }),
      encode({ s: 1 }),
    ]) {
      expect(() => cursorClause('createdAt', broken)).toThrow(BadRequestException);
    }
  });
});

describe('pageSort', () => {
  it('sorts newest first and breaks ties by id', () => {
    expect(pageSort('createdAt')).toEqual({ createdAt: -1, _id: -1 });
  });
});

describe('allOf', () => {
  it('drops what is empty and wraps several parts in $and', () => {
    expect(allOf()).toEqual({});
    expect(allOf(null, undefined, {})).toEqual({});
    expect(allOf({ status: 'PENDING' }, null)).toEqual({ status: 'PENDING' });
    expect(allOf({ a: 1 }, { b: 2 })).toEqual({ $and: [{ a: 1 }, { b: 2 }] });
  });
});

describe('searchClause', () => {
  it('ignores a blank term', () => {
    expect(searchClause(undefined, ['name'])).toBeNull();
    expect(searchClause('   ', ['name'])).toBeNull();
  });

  it('wants every word to match one of the fields', () => {
    expect(searchClause('Sara  Ali', ['firstName', 'lastName'])).toEqual({
      $and: [
        { $or: [{ firstName: /Sara/i }, { lastName: /Sara/i }] },
        { $or: [{ firstName: /Ali/i }, { lastName: /Ali/i }] },
      ],
    });
  });

  it('treats special characters as plain text and caps the number of words', () => {
    expect(searchClause('a.b', ['name'])).toEqual({
      $and: [{ $or: [{ name: /a\.b/i }] }],
    });
    expect(searchClause('1 2 3 4 5 6 7', ['name'])?.$and).toHaveLength(5);
  });
});
