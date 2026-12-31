// The fest runs on Indian time, whatever the clock of the device or the server says.
const timeZone = "Asia/Kolkata";
export const istTime = (date: string, time = "00:00") => new Date(`${date}T${time}:00+05:30`);

const isoDay = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" });
const clock = new Intl.DateTimeFormat("en-IN", { timeZone, hour: "numeric", minute: "2-digit" });
const dayMonth = new Intl.DateTimeFormat("en-IN", { timeZone, day: "numeric", month: "short" });
const weekday = new Intl.DateTimeFormat("en-IN", { timeZone, weekday: "short" });

// The form date inputs use, such as 2026-12-27.
export const dayOf = (moment: Date) => isoDay.format(moment);

// The space before "pm" never breaks, so "pm" is not left alone on the next line.
export const formatTime = (iso: string) => clock.format(new Date(iso)).replace(/\s/, "\u00a0");
// "26 Dec, Sat"
export const formatDay = (iso: string) => `${dayMonth.format(new Date(iso))}, ${weekday.format(new Date(iso))}`;
// "26 Dec, Sat, 6:30 pm"
export const formatMoment = (iso: string) => `${formatDay(iso)}, ${formatTime(iso)}`;

// "27 Dec, Sun, 10:00 am – 12:00 pm", with the second day added only when it is a different one.
export function formatRange(startsAt: string, endsAt: string) {
  const sameDay = dayOf(new Date(startsAt)) === dayOf(new Date(endsAt));
  return `${formatMoment(startsAt)} – ${sameDay ? formatTime(endsAt) : formatMoment(endsAt)}`;
}
