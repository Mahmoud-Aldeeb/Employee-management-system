import { auditFieldLabel } from "@/lib/constants";
import { ENGLISH_DISPLAY, type Display } from "@/lib/i18n/display";
import type { AuditChange } from "@/types";

export function formatAuditValue(value: unknown) {
  if (value === null || value === undefined || value === "") return "—";
  if (Array.isArray(value)) {
    return value.length > 0 ? value.join(", ") : "—";
  }
  if (
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean"
  ) {
    return String(value);
  }
  return JSON.stringify(value);
}

export function formatAuditChange(
  { field, from, to }: AuditChange,
  display: Display = ENGLISH_DISPLAY,
) {
  const label = auditFieldLabel(field, display);
  if (from === null || from === undefined) {
    return display.t("auditLog.change.set", { label, value: formatAuditValue(to) });
  }
  return display.t("auditLog.change.fromTo", {
    label,
    from: formatAuditValue(from),
    to: formatAuditValue(to),
  });
}
