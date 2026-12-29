const clock = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

// "29 Dec, 6:30 pm" in India, for messages.
export const shortTime = (moment: Date) => clock.format(moment);
export const timeRange = (startsAt: Date, endsAt: Date) => `${shortTime(startsAt)} – ${shortTime(endsAt)}`;
