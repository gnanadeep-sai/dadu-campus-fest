import { type EntryTimes, istTime } from "@fest/shared";

// Everything on screen is Indian time, even if the device is set to another time zone.
const timeZone = "Asia/Kolkata";
export const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

const isoDay = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" });
const clock = new Intl.DateTimeFormat("en-IN", { timeZone, hour: "numeric", minute: "2-digit" });
const exactClock = new Intl.DateTimeFormat("en-IN", { timeZone, hour: "numeric", minute: "2-digit", second: "2-digit" });
const dayMonth = new Intl.DateTimeFormat("en-IN", { timeZone, day: "numeric", month: "short" });
const weekday = new Intl.DateTimeFormat("en-IN", { timeZone, weekday: "short" });
const formTime = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit" });

// The form date inputs use, such as 2026-12-27.
export const dayOf = (moment: Date) => isoDay.format(moment);
// The form time inputs use, such as 18:00.
export const timeOf = (moment: Date) => formTime.format(moment);
export const addDays = (day: string, days: number) => dayOf(new Date(istTime(day).getTime() + days * DAY));

// Indian time is 5:30 ahead of UTC, so its full hours are the half hours of UTC.
const nextFullHour = () => new Date((Math.ceil(Date.now() / HOUR - 0.5) + 0.5) * HOUR);

export const formatTime = (iso: string) => clock.format(new Date(iso));
// "6:30:05 pm", where the order of things matters
export const formatExactTime = (iso: string) => exactClock.format(new Date(iso));
// "26 Dec, Sat"
export const formatDay = (iso: string) => `${dayMonth.format(new Date(iso))}, ${weekday.format(new Date(iso))}`;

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

// "27 Dec, Sun, 10:00 am – 12:00 pm", with the second day added only when it is a different one.
export function formatRange(startsAt: string, endsAt: string) {
  const sameDay = dayOf(new Date(startsAt)) === dayOf(new Date(endsAt));
  const end = sameDay ? formatTime(endsAt) : `${formatDay(endsAt)}, ${formatTime(endsAt)}`;
  return `${formatDay(startsAt)}, ${formatTime(startsAt)} – ${end}`;
}

// When an attendee may enter by the main gate.
export function formatEntryTimes({ earliest, latest }: EntryTimes) {
  if (earliest && latest) return formatRange(earliest, latest);
  if (earliest) return `from ${formatDay(earliest)}, ${formatTime(earliest)}`;
  if (latest) return `until ${formatDay(latest)}, ${formatTime(latest)}`;
  return "any time";
}
