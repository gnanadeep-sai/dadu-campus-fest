import type { Venue, WaitingRequest } from "@fest/shared";
import { formatDay, formatMinutes, formatRange, formatTime } from "../../lib/time";

type Choice = WaitingRequest["choices"][number];

// The rooms a club can use: big enough, and one it listed unless any room is fine.
export const roomsFor = ({ headcount, anyRoom, choices }: WaitingRequest, venues: Venue[]) =>
  venues.filter(({ id, capacity }) => capacity >= headcount && (anyRoom || choices.some(({ venueId }) => venueId === id)));

// What the club asked for, above the fields where a coordinator decides something else.
export function ClubWishes({ request, onUse }: { request: WaitingRequest; onUse: (choice: Choice) => void }) {
  const { minMinutes, maxMinutes, earliestStart, latestEnd, choices, anyRoom } = request;
  return (
    <section className="rounded-lg border border-line p-3">
      <h3 className="font-semibold">What {request.requestedBy.name} asked for</h3>
      <p className="mt-1 text-ink-soft">
        {minMinutes === maxMinutes ? formatMinutes(minMinutes) : `${formatMinutes(minMinutes)} to ${formatMinutes(maxMinutes)}`}, between{" "}
        {formatRange(earliestStart, latestEnd)}
      </p>
      {choices.length > 0 && (
        <ol className="mt-2 space-y-1">
          {choices.map((choice, i) => (
            <li key={i} className="flex items-center justify-between gap-3">
              <span className="min-w-0 wrap-break-word">
                {i + 1}. {choice.venue}, {choice.startsAt ? `${formatTime(choice.startsAt)}, ${formatDay(choice.startsAt)}` : "any time"}
              </span>
              <button
                type="button"
                aria-label={`Use preference ${i + 1}`}
                onClick={() => onUse(choice)}
                className="shrink-0 rounded-md px-2 py-1 font-medium text-brand-ink hover:bg-brand-tint"
              >
                Use
              </button>
            </li>
          ))}
        </ol>
      )}
      <p className="mt-2 text-ink-soft">
        {anyRoom ? `Any ${choices.length > 0 ? "other " : ""}big enough room is fine.` : "No other room is fine."}
      </p>
    </section>
  );
}
