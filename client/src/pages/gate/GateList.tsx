import type { Gate } from "@fest/shared";
import { Link } from "react-router";
import { rowTexts } from "../../components/styles";
import { formatRange } from "../../lib/time";

// The events where this person may let people in: their own, and those they help with.
export function GateList({ gates }: { gates: Gate[] }) {
  return (
    <ul className="divide-y divide-line">
      {gates.map((gate) => (
        <li key={gate.id}>
          <Link to={`/check-in/${gate.id}`} className="flex items-center justify-between gap-4 px-4 py-3 text-sm -outline-offset-2 hover:bg-subtle">
            <div className={`${rowTexts} xl:grid-cols-2`}>
              <h2 className="text-base font-semibold wrap-break-word">{gate.name}</h2>
              <p className="text-ink-soft">
                {gate.venue} · {formatRange(gate.startsAt, gate.endsAt)}
                {Date.parse(gate.startsAt) <= Date.now() && <span className="font-medium text-brand-ink"> · On now</span>}
              </p>
            </div>
            <span className="shrink-0 text-right text-ink-soft tabular-nums">
              {gate.admitted} of {gate.expected} let in
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
