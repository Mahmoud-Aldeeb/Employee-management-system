import { format } from "date-fns";
import type { LatenessPolicy, PayrollLine } from "@/types";

export const MONTHS = Array.from({ length: 12 }, (_, index) => index + 1);

export const LATENESS_POLICY_LABELS: Record<LatenessPolicy, string> = {
  NONE: "Not charged",
  PER_LATE_DAY: "A share of a day for each late day",
  PRORATED: "The minutes late, charged pro rata",
};

/** `November 2026`, the way a payslip names its month. */
export function payrollPeriodName(month: number, year: number) {
  return format(new Date(year, month - 1, 1), "MMMM yyyy");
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

export function payrollLineStatus(line: PayrollLine) {
  if (line.status === "issued") return "Already issued";
  if (line.status === "skipped") return `Skipped: ${line.skipReason ?? "not eligible"}`;
  return "Ready";
}

/** What a run would charge, in the words of the settings it follows. */
export function payrollRuleSummary(rules: {
  absencePayDays: number;
  latenessPolicy: LatenessPolicy;
  latenessPayDays: number;
  payrollDaysPerMonth: number;
}) {
  const absence =
    rules.absencePayDays === 0
      ? "Absence is not charged"
      : `Each absent day costs ${rules.absencePayDays} ${rules.absencePayDays === 1 ? "day" : "days"} of pay`;

  const lateness =
    rules.latenessPolicy === "NONE"
      ? "lateness is not charged"
      : rules.latenessPolicy === "PER_LATE_DAY"
        ? `each late day costs ${rules.latenessPayDays} ${rules.latenessPayDays === 1 ? "day" : "days"} of pay`
        : "the minutes late are charged pro rata";

  return `${absence} and ${lateness}, on a ${rules.payrollDaysPerMonth}-day month.`;
}
