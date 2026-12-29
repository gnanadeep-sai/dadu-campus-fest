import type { flexibleChoices, flexibleRequests, venues } from "../../db/schema";

const MINUTE = 60_000;

// Whether a room and time is something the club said it accepts. "choices" are those of this request.
export function fitsWishes(
  request: typeof flexibleRequests.$inferSelect,
  choices: (typeof flexibleChoices.$inferSelect)[],
  room: typeof venues.$inferSelect,
  startsAt: Date,
  endsAt: Date,
): boolean {
  const length = (endsAt.getTime() - startsAt.getTime()) / MINUTE;
  const roomAccepted =
    request.anyRoom ||
    choices.some(({ venueId, startsAt: start }) => venueId === room.id && (start === null || start.getTime() === startsAt.getTime()));
  return (
    roomAccepted &&
    room.capacity >= request.headcount &&
    startsAt >= request.earliestStart &&
    endsAt <= request.latestEnd &&
    length >= request.minMinutes &&
    length <= request.maxMinutes
  );
}
