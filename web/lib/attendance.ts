import { ENGLISH_DISPLAY, type Display } from '@/lib/i18n/display';
import { formatHoursMinutes } from '@/lib/i18n/format';
import type { MessageKey } from '@/lib/i18n/messages';
import type { AttendanceRecord, DayType } from '@/types';

const DAY_TYPE_STYLES: Record<DayType, string> = {
  'Full Day': 'badge-success',
  'Three Quarter Day': 'bg-blue-100 text-blue-700',
  'Half Day': 'badge-warning',
  'Short Day': 'badge-danger',
};

const DAY_TYPE_KEYS: Record<DayType, MessageKey> = {
  'Full Day': 'dayType.full',
  'Three Quarter Day': 'dayType.threeQuarter',
  'Half Day': 'dayType.half',
  'Short Day': 'dayType.short',
};

export function getWorkingHoursDisplay(
  record: AttendanceRecord,
  display: Display = ENGLISH_DISPLAY,
) {
  const ongoing =
    record.workingHours === null && record.checkIn && !record.checkOut;
  const hours = ongoing
    ? (Date.now() - new Date(record.checkIn as string).getTime()) / 3_600_000
    : record.workingHours;

  if (hours === null) return '—';

  const label = formatHoursMinutes(display, Math.round(hours * 60));
  return ongoing ? display.t('hours.ongoing', { value: label }) : label;
}

export function getDayTypeDisplay(record: AttendanceRecord, display: Display = ENGLISH_DISPLAY) {
  if (record.dayType) {
    return {
      label: display.t(DAY_TYPE_KEYS[record.dayType]),
      className: DAY_TYPE_STYLES[record.dayType],
    };
  }
  if (record.checkIn && !record.checkOut) {
    return { label: display.t('dayType.inProgress'), className: 'bg-indigo-100 text-indigo-700' };
  }
  return null;
}
