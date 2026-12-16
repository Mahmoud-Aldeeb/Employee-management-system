import { LocationFlag } from '../../common/enums/location-flag.enum.js';
import { distanceMeters, type Coordinates } from './haversine.js';
import { MAX_READING_AGE_MS, type LocationSample } from './location-check.js';

/** Faster than a commercial flight, so two readings further apart than this cannot be the same person. */
export const MAX_PLAUSIBLE_SPEED_KMH = 900;

/** No phone resolves its own position better than a metre; anything below is a placeholder, not a reading. */
export const MIN_PLAUSIBLE_ACCURACY_M = 1;

const HOUR_MS = 3_600_000;
const METERS_PER_KILOMETER = 1000;

export interface PreviousReading extends Coordinates {
  at: Date;
}

function impliesImpossibleTravel(
  sample: LocationSample,
  previous: PreviousReading,
  now: Date,
) {
  const hours = (now.getTime() - previous.at.getTime()) / HOUR_MS;
  if (hours <= 0) return false;

  const kilometers = distanceMeters(sample, previous) / METERS_PER_KILOMETER;
  return kilometers / hours > MAX_PLAUSIBLE_SPEED_KMH;
}

/**
 * Why a reading cannot be true, or null when nothing about it is impossible.
 * The reading is still accepted: the flag only makes it reviewable later.
 */
export function flagForReading(
  sample: LocationSample,
  previous: PreviousReading | null,
  now: Date,
): LocationFlag | null {
  if (sample.capturedAt - now.getTime() > MAX_READING_AGE_MS) {
    return LocationFlag.FUTURE_TIMESTAMP;
  }
  if (sample.accuracy < MIN_PLAUSIBLE_ACCURACY_M) {
    return LocationFlag.SUSPICIOUS_ACCURACY;
  }
  if (previous && impliesImpossibleTravel(sample, previous, now)) {
    return LocationFlag.IMPOSSIBLE_JUMP;
  }
  return null;
}
