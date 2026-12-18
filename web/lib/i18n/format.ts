import { format } from 'date-fns';
import type { Display } from './display';
import { LOCALE_TAG, type Locale } from './locale';

/**
 * Dates and numbers written the way each language writes them.
 *
 * English keeps the exact strings the app has always shown (date-fns with the
 * same patterns). Arabic goes through `Intl` with the `ar-EG` tag, which gives
 * Arabic month names and Arabic-Indic digits.
 *
 * Formatters are cached: building an `Intl.DateTimeFormat` per render is slow
 * enough to show on a long table.
 */
const formatters = new Map<string, Intl.DateTimeFormat>();

function intl(locale: Locale, options: Intl.DateTimeFormatOptions) {
  const key = `${locale}|${JSON.stringify(options)}`;
  let formatter = formatters.get(key);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(LOCALE_TAG[locale], options);
    formatters.set(key, formatter);
  }
  return formatter;
}

const numbers = new Map<Locale, Intl.NumberFormat>();

function numberFormat(locale: Locale) {
  let formatter = numbers.get(locale);
  if (!formatter) {
    formatter = new Intl.NumberFormat(LOCALE_TAG[locale]);
    numbers.set(locale, formatter);
  }
  return formatter;
}

export function formatNumber(locale: Locale, value: number) {
  return numberFormat(locale).format(value);
}

/** One decimal place, the way the average hours are written. */
export function formatDecimal(locale: Locale, value: number, digits = 1) {
  return new Intl.NumberFormat(LOCALE_TAG[locale], {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
}

/** A day in a table: "Dec 17, 2026" or "١٧ ديسمبر ٢٠٢٦". */
export function formatDayLabel(locale: Locale, date: Date) {
  return locale === 'ar'
    ? intl(locale, { day: '2-digit', month: 'short', year: 'numeric' }).format(date)
    : format(date, 'MMM dd, yyyy');
}

/** A clock time: "09:15 AM" or "٠٩:١٥ ص". */
export function formatClock(locale: Locale, date: Date) {
  return locale === 'ar'
    ? intl(locale, { hour: '2-digit', minute: '2-digit', hour12: true }).format(date)
    : format(date, 'hh:mm a');
}

/** A month heading: "December 2026" or "ديسمبر ٢٠٢٦". */
/** A day and its month, the way a card writes it: "Dec 17" or "17 ديسمبر". */
export function formatDayMonth(locale: Locale, date: Date) {
  return locale === 'ar'
    ? intl(locale, { day: 'numeric', month: 'short' }).format(date)
    : format(date, 'MMM dd');
}

export function formatMonth(locale: Locale, date: Date) {
  return locale === 'ar'
    ? intl(locale, { month: 'long', year: 'numeric' }).format(date)
    : format(date, 'MMMM yyyy');
}

/** A weekday with its day: "Sunday, Nov 22" or "الأحد، 22 نوفمبر". */
export function formatWeekdayDay(locale: Locale, date: Date) {
  return locale === 'ar'
    ? intl(locale, { weekday: 'long', day: 'numeric', month: 'short' }).format(date)
    : format(date, 'EEEE, MMM dd');
}

/** A weekday with a full date: "Sun, 22 Nov 2026" or "الأحد، 22 نوفمبر 2026". */
export function formatWeekdayDate(locale: Locale, date: Date) {
  return locale === 'ar'
    ? intl(locale, {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      }).format(date)
    : format(date, 'EEE, d MMM yyyy');
}

/** Just the day of the month, for a calendar cell. */
export function formatDayNumber(locale: Locale, date: Date) {
  return locale === 'ar' ? intl(locale, { day: 'numeric' }).format(date) : format(date, 'd');
}

/** A weekday heading, long or one letter, for a calendar row. */
export function formatWeekday(
  locale: Locale,
  date: Date,
  style: 'short' | 'long' | 'narrow',
) {
  if (locale === 'ar') return intl(locale, { weekday: style }).format(date);
  if (style === 'long') return format(date, 'EEEE');
  return format(date, style === 'short' ? 'EEE' : 'EEEEE');
}

/** Hours and minutes out of a total, with the digits of the language. */
export function formatHoursMinutes({ locale, t }: Display, totalMinutes: number) {
  return t('hours.hm', {
    hours: formatNumber(locale, Math.floor(totalMinutes / 60)),
    minutes: formatNumber(locale, totalMinutes % 60),
  });
}

/** How far from a work location, in the units the language uses. */
export function formatDistance(locale: Locale, meters: number) {
  if (meters >= 1000) {
    return `${formatDecimal(locale, meters / 1000)} ${locale === 'ar' ? 'كم' : 'km'}`;
  }
  return `${formatNumber(locale, meters)} ${locale === 'ar' ? 'م' : 'm'}`;
}
