// What stays of the typed text: digits, and a point with up to two more. Undefined when it does not fit.
export function onlyAmount(typed: string): string | undefined {
  const kept = typed.replace(/[^\d.]/g, "");
  return /^\d{0,6}(\.\d{0,2})?$/.test(kept) ? kept : undefined;
}

// "80" or "80.50" to paise, or undefined when it is not an amount. Works on the digits
// themselves, because decimals such as 80.10 are not exact.
export function readRupees(typed: string): number | undefined {
  const match = /^(\d{1,6})(?:\.(\d{0,2}))?$/.exec(typed.trim());
  if (!match) return undefined;
  return Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
}
