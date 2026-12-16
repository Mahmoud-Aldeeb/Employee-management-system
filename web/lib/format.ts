/** The code amounts are written in until the company settings say otherwise. */
export const DEFAULT_CURRENCY = "EGP";

/** Two decimals, the way the server rounds money before it writes it. */
function roundMoney(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Money as the app writes it: the settings' currency, two decimals, grouped.
 * The server keeps the same formatter in
 * `server-nest/src/payroll/payroll-rules.ts`, so a payslip on screen and the
 * PDF read the same.
 */
export function formatMoney(value: number, currency: string = DEFAULT_CURRENCY) {
  const amount = Math.abs(roundMoney(value)).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  return `${value < 0 ? "-" : ""}${currency} ${amount}`;
}

export function shortName(fullName: string) {
  const [first, ...rest] = fullName.trim().split(/\s+/);
  const last = rest.at(-1);

  return last ? `${first} ${last[0]}.` : first;
}
