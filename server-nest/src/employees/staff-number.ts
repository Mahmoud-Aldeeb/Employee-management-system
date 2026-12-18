import type { ClientSession, Connection } from 'mongoose';

/**
 * The staff number a company reads out loud: a fixed prefix, then the count of
 * employees ever numbered. It is separate from the database id, which nobody
 * can say over the phone.
 */
export const STAFF_NUMBER_PREFIX = 'EMP';

/** EMP-001, and EMP-1000 once the count outgrows the padding. */
export function formatStaffNumber(sequence: number) {
  return `${STAFF_NUMBER_PREFIX}-${String(sequence).padStart(3, '0')}`;
}

const COUNTERS = 'counters';
const COUNTER_ID = 'staffNumber';

interface CounterDocument {
  _id: string;
  seq: number;
}

/**
 * Reserves the next number. It runs inside the caller's transaction, so a
 * create that fails gives the number back, and two creates at the same moment
 * cannot read the same value: the increment is atomic.
 */
export async function nextStaffNumber(
  connection: Connection,
  session: ClientSession,
): Promise<string> {
  const counters = connection.collection<CounterDocument>(COUNTERS);
  const counter = await counters.findOneAndUpdate(
    { _id: COUNTER_ID },
    { $inc: { seq: 1 } },
    { upsert: true, returnDocument: 'after', session },
  );

  return formatStaffNumber(counter?.seq ?? 1);
}

const STAFF_NUMBER = /^[A-Za-z0-9][A-Za-z0-9/-]{1,19}$/;

/** What is wrong with a typed number, or null when nothing is. */
export function staffNumberProblem(value: string): string | null {
  if (!value) return 'Enter a staff number';
  if (!STAFF_NUMBER.test(value)) {
    return 'A staff number is 2 to 20 letters, digits, dashes or slashes';
  }
  return null;
}

/** Two numbers are the same number whatever the case it was typed in. */
export function sameStaffNumber(left: string, right: string) {
  return left.trim().toUpperCase() === right.trim().toUpperCase();
}
