import { getDay, parseISO } from "date-fns";
import { addDaysToKey } from "@/lib/dates";
import { formatTimestamp } from "@/lib/timestamps";
import type {
  ApproverPreview,
  AttendanceCorrection,
  AttendanceRecord,
  AttendanceSnapshot,
  CorrectionType,
} from "@/types";

export const CORRECTION_WINDOW_DAYS = 14;

export const CORRECTION_TYPES = [
  "MISSING_CHECK_OUT",
  "MISSING_CHECK_IN",
  "WRONG_TIME",
  "LOCATION_FAILED",
] as const satisfies readonly CorrectionType[];

export const CORRECTION_TYPE_LABELS: Record<CorrectionType, string> = {
  MISSING_CHECK_OUT: "Forgot to clock out",
  MISSING_CHECK_IN: "Forgot to clock in",
  WRONG_TIME: "Wrong time",
  LOCATION_FAILED: "Location problem",
};

export type FieldRule = "required" | "optional" | "hidden";

export interface TimeFields {
  checkIn: FieldRule;
  checkOut: FieldRule;
}

export function isWeekendKey(key: string) {
  const weekday = getDay(parseISO(key));
  return weekday === 5 || weekday === 6;
}

export function canCorrectDay(key: string, todayKey: string) {
  return (
    key <= todayKey &&
    key >= addDaysToKey(todayKey, -CORRECTION_WINDOW_DAYS) &&
    !isWeekendKey(key)
  );
}

export function latestWorkday(todayKey: string) {
  let key = addDaysToKey(todayKey, -1);
  while (isWeekendKey(key)) key = addDaysToKey(key, -1);
  return key;
}

export function fieldsFor(type: CorrectionType, isToday: boolean): TimeFields {
  switch (type) {
    case "MISSING_CHECK_OUT":
      return { checkIn: "hidden", checkOut: "required" };
    case "WRONG_TIME":
      return { checkIn: "optional", checkOut: "optional" };
    case "MISSING_CHECK_IN":
    case "LOCATION_FAILED":
      return { checkIn: "required", checkOut: isToday ? "optional" : "required" };
  }
}

export function suggestedType(
  record: AttendanceRecord | undefined,
  isToday = false,
): CorrectionType {
  if (!record) return "MISSING_CHECK_IN";
  if (isToday) return "WRONG_TIME";
  if (record.autoClosed || (record.checkIn && !record.checkOut)) {
    return "MISSING_CHECK_OUT";
  }
  return "WRONG_TIME";
}

export function pendingDayKeys(corrections: readonly AttendanceCorrection[]) {
  return new Set(
    corrections
      .filter((correction) => correction.status === "PENDING")
      .map((correction) => correction.date.slice(0, 10)),
  );
}

function clock(iso: string | null) {
  return iso ? formatTimestamp(iso).time : null;
}

export function describeProposal(
  correction: Pick<AttendanceCorrection, "proposedCheckIn" | "proposedCheckOut">,
) {
  const parts = [
    clock(correction.proposedCheckIn) && `In ${clock(correction.proposedCheckIn)}`,
    clock(correction.proposedCheckOut) && `Out ${clock(correction.proposedCheckOut)}`,
  ].filter(Boolean);

  return parts.length > 0 ? parts.join(" · ") : "—";
}

export function formatHours(hours: number | null) {
  if (hours === null) return "—";

  const minutes = Math.round(hours * 60);
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

export function describeSnapshot(snapshot: AttendanceSnapshot | null) {
  if (!snapshot) return "No record";

  const range = `${clock(snapshot.checkIn) ?? "—"} → ${clock(snapshot.checkOut) ?? "—"}`;
  const note = snapshot.autoClosed ? " (closed automatically)" : "";

  return `${range} · ${formatHours(snapshot.workingHours)}${note}`;
}

export function describeCorrectionRoute(preview: ApproverPreview) {
  if (preview.data.length > 0) {
    return `${preview.data[0].name} will review this request.`;
  }
  if (preview.needsAdmin) {
    return "You have no manager, so an administrator will review this request.";
  }
  return "Your manager is not available right now. Ask an admin to update your reporting line.";
}

export function windowStart(todayKey: string) {
  return addDaysToKey(todayKey, -CORRECTION_WINDOW_DAYS);
}

