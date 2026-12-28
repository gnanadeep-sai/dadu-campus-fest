import { formatRupees } from "@fest/shared";
import { Phones } from "../../components/Phones";
import { mainButton, panelScroll } from "../../components/styles";
import { useWithoutRoom } from "../../lib/events";
import { roomTexts } from "../events/roomTexts";

// Events that people have passes for, although there is no room yet. If one does not work out,
// people want their money back, so the club should be called early.
export function NoRoomList() {
  const { data, isError, refetch } = useWithoutRoom(true);
  if (!data) {
    return isError ? (
      <div role="alert" className="p-4">
        <p>Could not load the events.</p>
        <button type="button" onClick={() => refetch()} className={`${mainButton} mt-3`}>
          Try again
        </button>
      </div>
    ) : (
      <p role="status" className="p-4">
        Loading…
      </p>
    );
  }
  if (data.length === 0) return <p className="p-4 text-ink-soft">Every event with passes has a room.</p>;
  return (
    <div className={panelScroll}>
      <p className="border-b border-line p-4 text-sm text-ink-soft">People already have passes for these events. Call the club if a room is not coming.</p>
      <ul className="divide-y divide-line">
        {data.map((event) => (
          <li key={event.id} className="flex items-start justify-between gap-4 px-4 py-3 text-sm">
            <div className="min-w-0">
              <h2 className="text-base font-semibold wrap-break-word">{event.name}</h2>
              <p className="text-ink-soft wrap-break-word">
                {event.organiser} · {event.phones.length > 0 ? <Phones phones={event.phones} /> : "no contact number"}
              </p>
              <p className="text-ink-soft wrap-break-word">
                {roomTexts[event.room.state]}
                {event.room.reason && `: ${event.room.reason}`}
              </p>
            </div>
            <p className="shrink-0 text-right text-ink-soft tabular-nums">
              {event.passes} {event.passes === 1 ? "pass" : "passes"}
              {event.takenPaise > 0 && <span className="block font-medium text-ink">{formatRupees(event.takenPaise)} paid</span>}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}
