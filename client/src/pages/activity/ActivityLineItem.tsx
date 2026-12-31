import { type ActivityLine, activityLabels, formatRupees, type Named } from "@fest/shared";
import type { FilterChanges } from "../../lib/activity";
import { formatDay, formatExactTime } from "../../lib/time";
import { Badge } from "../bookings/Badge";

// One thing that happened. Pressing a name shows only what belongs to it.
export function ActivityLineItem({ line, onFilter }: { line: ActivityLine; onFilter: (changes: FilterChanges) => void }) {
  const { actor, stranger, action, outcome, person, event, venue, amountPaise, details, changes, at } = line;
  const about: { label: string; one: Named; filter: FilterChanges }[] = [
    ...(person ? [{ label: "Person", one: person, filter: { person: person.id } }] : []),
    ...(event ? [{ label: "Event", one: event, filter: { event: event.id } }] : []),
    ...(venue ? [{ label: "Room", one: venue, filter: { venue: venue.id } }] : []),
  ];
  return (
    <li className="flex items-start justify-between gap-4 px-4 py-3 text-sm xl:items-baseline">
      <div className="min-w-0 xl:flex xl:flex-wrap xl:items-baseline xl:gap-x-5">
        <p className="wrap-break-word text-ink-soft">
          <span className="mr-2 text-base font-medium text-ink">{activityLabels[action]}</span>
          {outcome === "refused" && <Badge look="bad" label="Refused" />} by{" "}
          {actor ? <Name one={actor} onPress={() => onFilter({ person: actor.id })} /> : (stranger ?? "someone who is not signed in")}
          {actor?.role && `, ${actor.role}`}
        </p>
        <div className="flex flex-wrap gap-x-4 text-ink-soft empty:hidden">
          {about.map(({ label, one, filter }) => (
            <span key={label} className="min-w-0 wrap-break-word">
              {label}: <Name one={one} onPress={() => onFilter(filter)} />
            </span>
          ))}
          {amountPaise !== null && <span className="font-medium text-ink tabular-nums">{formatRupees(amountPaise)}</span>}
          {details && <span className={`min-w-0 wrap-break-word ${outcome === "refused" ? "text-danger-ink" : "text-ink"}`}>{details}</span>}
          {changes.map(({ what, before, after }) => (
            <span key={what} className="min-w-0 wrap-break-word">
              {what}: <span className="line-through">{before}</span> → <span className="text-ink">{after}</span>
            </span>
          ))}
        </div>
      </div>
      <div className="shrink-0 text-right text-ink-soft tabular-nums xl:flex xl:items-baseline xl:gap-3">
        <p>{formatExactTime(at)}</p>
        <p className="text-xs">{formatDay(at)}</p>
      </div>
    </li>
  );
}

function Name({ one, onPress }: { one: Named; onPress: () => void }) {
  return (
    <button type="button" title={`Show only ${one.name}`} onClick={onPress} className="max-w-full text-left font-medium text-brand-ink wrap-break-word hover:underline">
      {one.name}
    </button>
  );
}
