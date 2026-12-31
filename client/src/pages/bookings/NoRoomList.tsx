import { formatRupees } from "@fest/shared";
import { Link } from "react-router";
import { Loading } from "../../components/Loading";
import { Phones } from "../../components/Phones";
import { panelScroll, rowOpener, rowTexts } from "../../components/styles";
import { useWithoutRoom } from "../../lib/events";
import { roomTexts } from "../events/roomTexts";

// Events that people have passes for, although there is no room yet. If one does not work out,
// people want their money back, so the club should be called early.
export function NoRoomList() {
  const { data, isError, refetch } = useWithoutRoom(true);
  if (!data) {
    return <Loading what="the events" failed={isError} onRetry={refetch} inPanel />;
  }
  if (data.length === 0) return <p className="p-4 text-ink-soft">Every event with passes has a room.</p>;
  return (
    <div className={panelScroll}>
      <p className="border-b border-line p-4 text-sm text-ink-soft">People already have passes for these events. Call the club if a room is not coming.</p>
      <ul className="divide-y divide-line">
        {data.map((event) => (
          <li key={event.id} className="relative flex items-start justify-between gap-4 px-4 py-3 xl:items-center text-sm hover:bg-subtle">
            <div className={`${rowTexts} xl:grid-cols-3`}>
              <h2 className="text-base font-semibold wrap-break-word">
                <Link to={`/events?event=${event.id}`} className={rowOpener}>
                  {event.name}
                </Link>
              </h2>
              <div>
                <p className="text-ink-soft wrap-break-word">
                  {event.organiser}
                  {event.phones.length === 0 && " · no contact number"}
                </p>
                {event.phones.length > 0 && (
                  <p>
                    <span className="relative">
                      <Phones phones={event.phones} />
                    </span>
                  </p>
                )}
              </div>
              <p className="text-ink-soft wrap-break-word">
                {roomTexts[event.room.state]}
                {event.room.reason && `: ${event.room.reason}`}
              </p>
            </div>
            <p className="shrink-0 text-right text-ink-soft tabular-nums xl:w-28">
              {event.passes} {event.passes === 1 ? "pass" : "passes"}
              {event.takenPaise > 0 && <span className="block font-medium text-ink">{formatRupees(event.takenPaise)} paid</span>}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}
