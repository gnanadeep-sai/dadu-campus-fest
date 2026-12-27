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
  if (anyRoom) rooms.push(choices.length > 0 ? "any other big enough room" : "Any big enough room");
  return (
    <li className="p-4 text-sm">
      <div className="flex items-start justify-between gap-3">
        <h2 className="min-w-0 text-base font-semibold wrap-break-word">{purpose}</h2>
        <Badge {...badges[status]} />
      </div>
      <p className="mt-1">
        {length}, between {formatRange(earliestStart, latestEnd)}
      </p>
      <p className="mt-1 text-ink-soft wrap-break-word">{rooms.join(", then ")}</p>
      <p className="mt-1 text-ink-soft wrap-break-word">
        {showRequester && `${requestedBy.name} · `}
        {headcount.toLocaleString("en-IN")} {headcount === 1 ? "person" : "people"}
      </p>
      {requirements && <p className="mt-1 whitespace-pre-line text-ink-soft wrap-break-word">Needs: {requirements}</p>}
      {request.rejectionReason && <p className="mt-1 text-danger-ink wrap-break-word">Rejected: {request.rejectionReason}</p>}
      <div className="mt-3 flex flex-wrap gap-2 empty:hidden">{children}</div>
    </li>
  );
}
