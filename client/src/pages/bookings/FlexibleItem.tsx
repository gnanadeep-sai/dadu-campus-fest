import type { FlexibleRequest } from "@fest/shared";
import type { ReactNode } from "react";
import { formatDay, formatMinutes, formatRange, formatTime } from "../../lib/time";
import { Badge } from "./Badge";

const badges = {
  waiting: { label: "Waiting for a room", look: "quiet" },
  rejected: { label: "Rejected", look: "bad" },
  withdrawn: { label: "Cancelled", look: "quiet" },
} as const;

interface FlexibleItemProps {
  request: FlexibleRequest;
  showRequester: boolean;
  children: ReactNode; // the buttons
}

export function FlexibleItem({ request, showRequester, children }: FlexibleItemProps) {
  const { purpose, requestedBy, headcount, requirements, minMinutes, maxMinutes, earliestStart, latestEnd, choices, anyRoom, status } = request;
  const length = minMinutes === maxMinutes ? formatMinutes(minMinutes) : `${formatMinutes(minMinutes)} to ${formatMinutes(maxMinutes)}`;
  const rooms = choices.map(({ venue, startsAt }) => (startsAt ? `${venue} at ${formatTime(startsAt)}, ${formatDay(startsAt)}` : venue));
  if (anyRoom) rooms.push(choices.length > 0 ? "Any other big enough room" : "Any big enough room");
  return (
    // On a computer the parts are columns, so many requests can be compared
    <li className="gap-x-6 px-4 py-3 text-sm lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,5fr)_minmax(0,5fr)_auto]">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-x-2">
          <h2 className="min-w-0 text-base font-semibold wrap-break-word">{purpose}</h2>
          {/* A coordinator looks at a list where everything is waiting */}
          {!(showRequester && status === "waiting") && <Badge {...badges[status]} />}
        </div>
        <p className="text-ink-soft wrap-break-word">
          {showRequester && `${requestedBy.name} · `}
          {headcount.toLocaleString("en-IN")} {headcount === 1 ? "person" : "people"}
        </p>
        {requirements && <p className="mt-1 whitespace-pre-line text-ink-soft wrap-break-word">Needs: {requirements}</p>}
        {request.rejectionReason && <p className="mt-1 text-danger-ink wrap-break-word">Rejected: {request.rejectionReason}</p>}
      </div>
      <div className="min-w-0 max-lg:mt-1">
        <p>{length}</p>
        <p className="text-ink-soft">between {formatRange(earliestStart, latestEnd)}</p>
      </div>
      <ol className="min-w-0 text-ink-soft wrap-break-word max-lg:mt-1">
        {rooms.map((room, i) => (
          <li key={i}>
            {rooms.length > 1 && `${i + 1}. `}
            {room}
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap content-start items-start gap-2 max-lg:mt-3 max-lg:empty:hidden lg:max-w-80 lg:min-w-37 lg:justify-end">{children}</div>
    </li>
  );
}
