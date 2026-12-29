import { formatMoment, formatRange } from "@fest/shared";

// For messages and the log, in the same form as on the pages.
export const shortTime = (moment: Date) => formatMoment(moment.toISOString());
export const timeRange = (startsAt: Date, endsAt: Date) => formatRange(startsAt.toISOString(), endsAt.toISOString());
