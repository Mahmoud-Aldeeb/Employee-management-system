import { ENGLISH_DISPLAY, type Display } from '@/lib/i18n/display';
import type { MessageKey } from '@/lib/i18n/messages';
import { getErrorCode, getErrorMessage } from '@/lib/errors';
import { LocationRequestError, type LocationFailure } from '@/lib/geolocation';

export interface ClockProblem {
  title: string;
  detail: string;
}

const DEVICE_KEYS: Record<LocationFailure, { title: MessageKey; detail: MessageKey }> = {
  PERMISSION_DENIED: {
    title: 'clockProblem.PERMISSION_DENIED.title',
    detail: 'clockProblem.PERMISSION_DENIED.detail',
  },
  UNAVAILABLE: {
    title: 'clockProblem.UNAVAILABLE.title',
    detail: 'clockProblem.UNAVAILABLE.detail',
  },
  TIMEOUT: {
    title: 'clockProblem.TIMEOUT.title',
    detail: 'clockProblem.TIMEOUT.detail',
  },
  UNSUPPORTED: {
    title: 'clockProblem.UNSUPPORTED.title',
    detail: 'clockProblem.UNSUPPORTED.detail',
  },
};

const SERVER_TITLE_KEYS: Record<string, MessageKey> = {
  LOCATION_REQUIRED: 'clockProblem.LOCATION_REQUIRED.title',
  LOCATION_LOW_ACCURACY: 'clockProblem.LOCATION_LOW_ACCURACY.title',
  LOCATION_STALE: 'clockProblem.LOCATION_STALE.title',
  OUTSIDE_WORKPLACE: 'clockProblem.OUTSIDE_WORKPLACE.title',
};

/**
 * Why a clock in or out did not happen. The title is ours and translated; the
 * detail of a server refusal is the server's own sentence, which is English.
 */
export function describeClockError(
  error: unknown,
  display: Display = ENGLISH_DISPLAY,
): ClockProblem {
  if (error instanceof LocationRequestError) {
    const keys = DEVICE_KEYS[error.reason];
    return { title: display.t(keys.title), detail: display.t(keys.detail) };
  }

  const code = getErrorCode(error);
  return {
    title: display.t((code && SERVER_TITLE_KEYS[code]) || 'clockProblem.UNKNOWN.title'),
    detail: getErrorMessage(error),
  };
}
