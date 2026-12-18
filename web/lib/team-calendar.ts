import { leaveTypeLabel } from "@/lib/constants";
import { dayFromKey } from "@/lib/dates";
import { ENGLISH_DISPLAY, type Display } from "@/lib/i18n/display";
import { formatMonth, formatWeekdayDay } from "@/lib/i18n/format";
import type { TeamCalendarEntry } from "@/types";

export function monthTitle(month: string, display: Display = ENGLISH_DISPLAY) {
  return formatMonth(display.locale, dayFromKey(`${month}-01`));
}

export function dayTitle(date: string, display: Display = ENGLISH_DISPLAY) {
  return formatWeekdayDay(display.locale, dayFromKey(date));
}

export function entryKind(
  entry: TeamCalendarEntry,
  display: Display = ENGLISH_DISPLAY,
) {
  const kind = entry.type
    ? leaveTypeLabel(entry.type, display)
    : display.t("teamCalendar.onLeave");

  if (entry.cancellationPending) {
    return display.t("teamCalendar.kind.cancellationAsked", { kind });
  }
  return entry.status === "PENDING"
    ? display.t("teamCalendar.kind.pending", { kind })
    : kind;
}

export function describeEntry(
  entry: TeamCalendarEntry,
  display: Display = ENGLISH_DISPLAY,
) {
  return `${entry.employeeName} · ${entryKind(entry, display)}`;
}
