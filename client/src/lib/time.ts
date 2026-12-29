import { dayOf, type EntryTimes, formatMoment, formatRange, istTime } from "@fest/shared";

export { dayOf, formatDay, formatMoment, formatRange, formatTime } from "@fest/shared";

const timeZone = "Asia/Kolkata";
export const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

const exactClock = new Intl.DateTimeFormat("en-IN", { timeZone, hour: "numeric", minute: "2-digit", second: "2-digit" });
const formTime = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit" });

// The form time inputs use, such as 18:00.
export const timeOf = (moment: Date) => formTime.format(moment);
export const addDays = (day: string, days: number) => dayOf(new Date(istTime(day).getTime() + days * DAY));

// Indian time is 5:30 ahead of UTC, so its full hours are the half hours of UTC.
const nextFullHour = () => new Date((Math.ceil(Date.now() / HOUR - 0.5) + 0.5) * HOUR);

// "6:30:05 pm", where the order of things matters
export const formatExactTime = (iso: string) => exactClock.format(new Date(iso));

// Where and when an event is. Both are empty until its room is confirmed.
export const formatPlace = ({ venue, startsAt, endsAt }: { venue: string | null; startsAt: string | null; endsAt: string | null }) =>
  venue && startsAt && endsAt ? `${venue} · ${formatRange(startsAt, endsAt)}` : "Room and time to be announced";

// Nothing can start in the past, so suggest the next full hour instead.
export const notPast = (moment: Date) => (moment.getTime() > Date.now() ? moment : nextFullHour());

// Every half hour at which something of this length still fits between two moments.
export function startsBetween(from: string, to: string, minutes: number): string[] {
  const starts: string[] = [];
  const last = Date.parse(to) - minutes * 60_000;
  for (let start = Date.parse(from); start <= last; start += HOUR / 2) starts.push(new Date(start).toISOString());
  return starts;
}

// "1 h 30 min"
export function formatMinutes(minutes: number) {
  const hours = Math.floor(minutes / 60);
  return [hours > 0 && `${hours} h`, minutes % 60 > 0 && `${minutes % 60} min`].filter(Boolean).join(" ");
}

// When an attendee may enter by the main gate.
export function formatEntryTimes({ earliest, latest }: EntryTimes) {
  if (earliest && latest) return formatRange(earliest, latest);
  if (earliest) return `from ${formatMoment(earliest)}`;
  if (latest) return `until ${formatMoment(latest)}`;
  return "any time";
}
