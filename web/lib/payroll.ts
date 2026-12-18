import { ENGLISH_DISPLAY, type Display } from "@/lib/i18n/display";
import { formatMonth, formatNumber } from "@/lib/i18n/format";
import type { LatenessPolicy, PayrollLine } from "@/types";

export const MONTHS = Array.from({ length: 12 }, (_, index) => index + 1);

export const LATENESS_POLICY_LABELS: Record<LatenessPolicy, string> = {
  NONE: "Not charged",
  PER_LATE_DAY: "A share of a day for each late day",
  PRORATED: "The minutes late, charged pro rata",
};

/** `November 2026`, the way a payslip names its month. */
export function payrollPeriodName(
  month: number,
  year: number,
  display: Display = ENGLISH_DISPLAY,
) {
  return formatMonth(display.locale, new Date(year, month - 1, 1));
}

/** The month payroll is usually run for: the one that just ended. */
export function previousMonth(today: Date = new Date()) {
  const month = today.getMonth() === 0 ? 12 : today.getMonth();
  const year = today.getMonth() === 0 ? today.getFullYear() - 1 : today.getFullYear();

  return { month, year };
}

export function payrollFileName(month: number, year: number) {
  return `payroll-${year}-${String(month).padStart(2, "0")}.xlsx`;
}

/** `payslips-2026-12-14.xlsx`, the name the server gives the list's sheet. */
export function payslipsFileName(today: Date = new Date()) {
  return `payslips-${today.toISOString().slice(0, 10)}.xlsx`;
}

export function payslipFileName(payslip: {
  employee?: { firstName: string; lastName: string } | null;
  month: number;
  year: number;
}) {
  const name = `${payslip.employee?.firstName ?? "employee"}-${payslip.employee?.lastName ?? ""}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  return `payslip-${name || "employee"}-${String(payslip.month).padStart(2, "0")}-${payslip.year}.pdf`;
}

export function payrollLineStatus(line: PayrollLine, display: Display = ENGLISH_DISPLAY) {
  if (line.status === "issued") return display.t("payrollStatus.issued");
  if (line.status === "skipped") {
    return display.t("payrollStatus.skipped", {
      reason: line.skipReason ?? display.t("payrollStatus.notEligible"),
    });
  }
  return display.t("payrollStatus.ready");
}

/** What a run would charge, in the words of the settings it follows. */
export function payrollRuleSummary(
  rules: {
    absencePayDays: number;
    latenessPolicy: LatenessPolicy;
    latenessPayDays: number;
    payrollDaysPerMonth: number;
  },
  display: Display = ENGLISH_DISPLAY,
) {
  const { t, locale } = display;
  const count = (value: number) => formatNumber(locale, value);

  const absence =
    rules.absencePayDays === 0
      ? t("payrollRules.noAbsence")
      : rules.absencePayDays === 1
        ? t("payrollRules.absenceOne")
        : t("payrollRules.absence", { days: count(rules.absencePayDays) });

  const lateness =
    rules.latenessPolicy === "NONE"
      ? t("payrollRules.noLateness")
      : rules.latenessPolicy === "PER_LATE_DAY"
        ? rules.latenessPayDays === 1
          ? t("payrollRules.latenessOne")
          : t("payrollRules.lateness", { days: count(rules.latenessPayDays) })
        : t("payrollRules.latenessProrated");

  return t("payrollRules.summary", {
    absence,
    lateness,
    days: count(rules.payrollDaysPerMonth),
  });
}
