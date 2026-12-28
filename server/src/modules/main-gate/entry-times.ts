import { istTime } from "@fest/shared";

const YEAR_FIRST = /^(\d{4})-(\d{1,2})-(\d{1,2})$/;
const DAY_FIRST = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/;
const CLOCK = /^(\d{1,2}):(\d{2})(?::\d{2})?\s*(am|pm)?$/i;

const two = (part: string | number = "") => String(part).padStart(2, "0");

// Reads "2026-12-30 09:00" as Indian time. Excel rewrites that to "30-12-2026 09:00" or
// "30/12/2026 9:00 AM" when it saves a file, so those work too, always with the day first.
export function readMoment(text: string): Date | null {
  const [, date = "", time = ""] = /^(\S+?)(?:\s+|T)(.+)$/.exec(text.trim()) ?? [];
  const [, year, month, day] = YEAR_FIRST.exec(date) ?? [];
  const [, otherDay, otherMonth, otherYear] = DAY_FIRST.exec(date) ?? [];
  const [, hours, minutes = "", half] = CLOCK.exec(time) ?? [];
  if (!(year ?? otherYear) || !hours) return null;

  let hour = Number(hours);
  if (half) {
    if (hour < 1 || hour > 12) return null;
    hour = (hour % 12) + (half.toLowerCase() === "pm" ? 12 : 0);
  }
  if (hour > 23 || Number(minutes) > 59) return null;
  const iso = `${year ?? otherYear}-${two(month ?? otherMonth)}-${two(day ?? otherDay)}`;
  // Days that do not exist, such as 31 February, would otherwise become another day.
  const midnight = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(midnight.getTime()) || midnight.toISOString().slice(0, 10) !== iso) return null;
  return istTime(iso, `${two(hour)}:${minutes}`);
}
