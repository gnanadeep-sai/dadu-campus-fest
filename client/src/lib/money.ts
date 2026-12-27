// "80" or "80.50" to paise, or undefined when it is not an amount. Works on the digits
// themselves, because decimals such as 80.10 are not exact in JavaScript (or Python).
export function readRupees(typed: string): number | undefined {
  const match = /^(\d{1,6})(?:\.(\d{1,2}))?$/.exec(typed.trim());
  if (!match) return undefined;
  return Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
}
