import { addDays, format, parseISO } from "date-fns";
import { ENGLISH_DISPLAY, type Display } from "@/lib/i18n/display";
import { formatDayLabel } from "@/lib/i18n/format";

const cairoFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Africa/Cairo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function cairoDateKey(date: Date = new Date()) {
  return cairoFormatter.format(date);
}

export function addDaysToKey(key: string, days: number) {
  return format(addDays(parseISO(key), days), "yyyy-MM-dd");
}

export function dayKey(value: string) {
  return value.slice(0, 10);
}

export function dayFromKey(value: string) {
  return parseISO(dayKey(value));
}

export function formatDayRange(start: string, end: string, display: Display = ENGLISH_DISPLAY) {
  const from = dayFromKey(start);
  const to = dayFromKey(end);
  const last = formatDayLabel(display.locale, to);

  if (dayKey(start) === dayKey(end)) return last;

  // The start of a range drops the year; the end keeps it.
  return display.locale === "ar"
    ? `${new Intl.DateTimeFormat("ar-EG-u-nu-latn", { day: "2-digit", month: "short" }).format(from)} - ${last}`
    : `${format(from, "MMM dd")} - ${last}`;
}
