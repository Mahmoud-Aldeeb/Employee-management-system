import { getDay, parseISO } from 'date-fns';
import { addDaysToKey } from '@/lib/dates';
import { ENGLISH_DISPLAY, type Display } from '@/lib/i18n/display';
import { formatHoursMinutes } from '@/lib/i18n/format';
import type { MessageKey } from '@/lib/i18n/messages';
import { formatTimestamp } from '@/lib/timestamps';
import type {
  ApproverPreview,
  AttendanceCorrection,
  AttendanceRecord,
  AttendanceSnapshot,
  CorrectionType,
} from '@/types';

export const CORRECTION_WINDOW_DAYS = 14;

export const CORRECTION_TYPES = [
  'MISSING_CHECK_OUT',
  'MISSING_CHECK_IN',
  'WRONG_TIME',
  'LOCATION_FAILED',
] as const satisfies readonly CorrectionType[];

const CORRECTION_TYPE_KEYS: Record<CorrectionType, MessageKey> = {
  MISSING_CHECK_OUT: 'correction.type.MISSING_CHECK_OUT',
  MISSING_CHECK_IN: 'correction.type.MISSING_CHECK_IN',
  WRONG_TIME: 'correction.type.WRONG_TIME',
  LOCATION_FAILED: 'correction.type.LOCATION_FAILED',
};

export function correctionTypeLabel(
  type: CorrectionType,
  display: Display = ENGLISH_DISPLAY,
) {
  return display.t(CORRECTION_TYPE_KEYS[type]);
}

export type FieldRule = 'required' | 'optional' | 'hidden';

export interface TimeFields {
  checkIn: FieldRule;
  checkOut: FieldRule;
}

/** Friday and Saturday, until the company settings load. */
export const DEFAULT_WEEKEND_DAYS: readonly number[] = [5, 6];

export function isWeekendKey(
  key: string,
  weekendDays: readonly number[] = DEFAULT_WEEKEND_DAYS,
) {
  return weekendDays.includes(getDay(parseISO(key)));
}

export function canCorrectDay(
  key: string,
  todayKey: string,
  weekendDays: readonly number[] = DEFAULT_WEEKEND_DAYS,
) {
  return (
    key <= todayKey &&
    key >= addDaysToKey(todayKey, -CORRECTION_WINDOW_DAYS) &&
    !isWeekendKey(key, weekendDays)
  );
}

export function latestWorkday(
  todayKey: string,
  weekendDays: readonly number[] = DEFAULT_WEEKEND_DAYS,
) {
  let key = addDaysToKey(todayKey, -1);
  while (isWeekendKey(key, weekendDays)) key = addDaysToKey(key, -1);
  return key;
}

export function fieldsFor(type: CorrectionType, isToday: boolean): TimeFields {
  switch (type) {
    case 'MISSING_CHECK_OUT':
      return { checkIn: 'hidden', checkOut: 'required' };
    case 'WRONG_TIME':
      return { checkIn: 'optional', checkOut: 'optional' };
    case 'MISSING_CHECK_IN':
    case 'LOCATION_FAILED':
      return { checkIn: 'required', checkOut: isToday ? 'optional' : 'required' };
  }
}

export function suggestedType(
  record: AttendanceRecord | undefined,
  isToday = false,
): CorrectionType {
  if (!record) return 'MISSING_CHECK_IN';
  if (isToday) return 'WRONG_TIME';
  if (record.autoClosed || (record.checkIn && !record.checkOut)) {
    return 'MISSING_CHECK_OUT';
  }
  return 'WRONG_TIME';
}

export function pendingDayKeys(corrections: readonly AttendanceCorrection[]) {
  return new Set(
    corrections
      .filter((correction) => correction.status === 'PENDING')
      .map((correction) => correction.date.slice(0, 10)),
  );
}

function clock(iso: string | null, display: Display) {
  return iso ? formatTimestamp(iso, display.locale).time : null;
}

export function describeProposal(
  correction: Pick<AttendanceCorrection, 'proposedCheckIn' | 'proposedCheckOut'>,
  display: Display = ENGLISH_DISPLAY,
) {
  const checkIn = clock(correction.proposedCheckIn, display);
  const checkOut = clock(correction.proposedCheckOut, display);
  const parts = [
    checkIn && display.t('proposal.in', { value: checkIn }),
    checkOut && display.t('proposal.out', { value: checkOut }),
  ].filter(Boolean);

  return parts.length > 0 ? parts.join(' · ') : '—';
}

export function formatHours(hours: number | null, display: Display = ENGLISH_DISPLAY) {
  if (hours === null) return '—';

  return formatHoursMinutes(display, Math.round(hours * 60));
}

export function describeSnapshot(
  snapshot: AttendanceSnapshot | null,
  display: Display = ENGLISH_DISPLAY,
) {
  if (!snapshot) return display.t('snapshot.noRecord');

  const range = `${clock(snapshot.checkIn, display) ?? '—'} → ${
    clock(snapshot.checkOut, display) ?? '—'
  }`;
  const note = snapshot.autoClosed ? display.t('snapshot.closedAutomatically') : '';

  return `${range} · ${formatHours(snapshot.workingHours, display)}${note}`;
}

export function describeCorrectionRoute(
  preview: ApproverPreview,
  display: Display = ENGLISH_DISPLAY,
) {
  if (preview.data.length > 0) {
    return display.t('correctionRoute.manager', { name: preview.data[0].name });
  }
  if (preview.needsAdmin) {
    return display.t('correctionRoute.admin');
  }
  return display.t('correctionRoute.none');
}

export function windowStart(todayKey: string) {
  return addDaysToKey(todayKey, -CORRECTION_WINDOW_DAYS);
}
