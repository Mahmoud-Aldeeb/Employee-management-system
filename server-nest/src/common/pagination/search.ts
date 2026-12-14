import { escapeRegex } from '../utils/escape-regex.js';
import type { MongoFilter } from './mongo-filter.js';

const MAX_WORDS = 5;

export function searchClause(
  term: string | undefined,
  fields: readonly string[],
): MongoFilter | null {
  const words = (term ?? '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return null;

  return {
    $and: words.slice(0, MAX_WORDS).map((word) => {
      const pattern = new RegExp(escapeRegex(word), 'i');
      return { $or: fields.map((field) => ({ [field]: pattern })) };
    }),
  };
}
