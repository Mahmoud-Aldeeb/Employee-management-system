import { DEFAULT_LOCALE, LOCALE_TAG, type Locale } from '@/lib/i18n/locale';

/**
 * A timestamp as the app writes it: the day and the clock, both in Cairo time.
 * English keeps the `en-GB` form it has always used; Arabic reads the same
 * options with the `ar-EG` tag.
 */
const formatters = new Map<Locale, { date: Intl.DateTimeFormat; time: Intl.DateTimeFormat }>();

function formattersFor(locale: Locale) {
  let pair = formatters.get(locale);
  if (!pair) {
    pair = {
      date: new Intl.DateTimeFormat(LOCALE_TAG[locale], {
        timeZone: 'Africa/Cairo',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }),
      time: new Intl.DateTimeFormat(LOCALE_TAG[locale], {
        timeZone: 'Africa/Cairo',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      }),
    };
    formatters.set(locale, pair);
  }
  return pair;
}

export function formatTimestamp(iso: string, locale: Locale = DEFAULT_LOCALE) {
  const instant = Date.parse(iso);
  const { date, time } = formattersFor(locale);

  return {
    date: date.format(instant),
    time: time.format(instant),
  };
}
