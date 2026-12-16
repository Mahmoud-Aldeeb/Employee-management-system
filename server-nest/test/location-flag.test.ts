import { describe, expect, it } from 'vitest';
import { LocationFlag } from '../src/common/enums/location-flag.enum.js';
import { flagForReading } from '../src/attendance/geo/location-flag.js';

const HOUR_MS = 3_600_000;
const CAIRO = { latitude: 30.0444, longitude: 31.2357 };
const SYDNEY = { latitude: -33.8688, longitude: 151.2093 };
const NOW = new Date('2026-12-16T06:00:00.000Z');

const reading = (at: Date, accuracy = 15) => ({
  ...CAIRO,
  accuracy,
  capturedAt: at.getTime(),
});

describe('Deciding whether a location reading can be true', () => {
  it('leaves the first reading of an employee alone', () => {
    expect(flagForReading(reading(NOW), null, NOW)).toBeNull();
  });

  it('accepts a reading a normal day of travel explains', () => {
    const previous = { ...CAIRO, at: new Date(NOW.getTime() - 16 * HOUR_MS) };

    expect(flagForReading(reading(NOW), previous, NOW)).toBeNull();
  });

  it('flags a reading that no flight could have reached in time', () => {
    const previous = { ...SYDNEY, at: new Date(NOW.getTime() - 2 * HOUR_MS) };

    expect(flagForReading(reading(NOW), previous, NOW)).toBe(
      LocationFlag.IMPOSSIBLE_JUMP,
    );
  });

  it('accepts the same distance once a day has passed', () => {
    const previous = { ...SYDNEY, at: new Date(NOW.getTime() - 24 * HOUR_MS) };

    expect(flagForReading(reading(NOW), previous, NOW)).toBeNull();
  });

  it('flags an accuracy no device can produce', () => {
    expect(flagForReading(reading(NOW, 0), null, NOW)).toBe(
      LocationFlag.SUSPICIOUS_ACCURACY,
    );
  });

  it('flags a reading taken in the future', () => {
    const later = new Date(NOW.getTime() + 10 * 60_000);

    expect(flagForReading(reading(later), null, NOW)).toBe(
      LocationFlag.FUTURE_TIMESTAMP,
    );
  });
});
