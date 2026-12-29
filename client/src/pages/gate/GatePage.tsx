import { Link, useLocation, useParams } from "react-router";
import { ArrowIcon } from "../../components/icons";
import { fittedPage, pageTitle, panel, panelScroll } from "../../components/styles";
import { isNotFound } from "../../lib/api";
import { useCheckIn, useGate } from "../../lib/passes";
import { formatRange, formatTime } from "../../lib/time";
import { NotFoundPage } from "../NotFoundPage";
import { Scanner } from "./Scanner";

// The door of one event.
export function GatePage() {
  const { eventId = "" } = useParams();
  const gate = useGate(eventId);
  const checkIn = useCheckIn();

  // Back to where they came from: the page of the event, or the list of doors.
  const fromEvent = (useLocation().state as { fromEvent?: boolean } | null)?.fromEvent === true;

  const back = (
    <Link to={fromEvent ? `/event/${eventId}` : "/events/check-in"} className="mb-2 flex w-fit items-center gap-1 text-sm font-medium text-brand-ink hover:underline">
      <ArrowIcon direction="left" />
      {fromEvent ? "Back to the event" : "All events"}
    </Link>
  );
  if (!gate.data) {
    if (isNotFound(gate.error)) return <NotFoundPage />;
    return (
      <>
        {back}
        <p role="status">{gate.isError ? gate.error.message : "Loading…"}</p>
      </>
    );
  }
  const { name, venue, startsAt, endsAt, capacity, expected, admitted, latest } = gate.data;
  return (
    <section data-own-scroll className={fittedPage}>
      {back}
      <div className={pageTitle}>
        <div className="min-w-0">
          <h1 className="text-xl font-bold wrap-break-word">{name}</h1>
          <p className="text-sm text-ink-soft">
            {venue} ({capacity} pax) · {formatRange(startsAt, endsAt)}
          </p>
        </div>
        <p className="shrink-0 text-right text-sm text-ink-soft tabular-nums">
          <span className="block text-2xl font-bold text-ink">{admitted}</span>
          of {expected} let in
        </p>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-4 md:flex-row">
        <Scanner
          waitingText="Point the camera at a pass."
          isPending={checkIn.isPending}
          error={checkIn.error}
          letIn={
            checkIn.data && (
              <>
                <p className="text-lg font-bold wrap-break-word">Let in: {checkIn.data.name}</p>
                <p className={checkIn.data.people > 1 ? "font-bold" : "text-sm"}>{checkIn.data.people > 1 ? `Up to ${checkIn.data.people} people` : "1 person"}</p>
              </>
            )
          }
          onCode={(code, onDone) => checkIn.mutate({ eventId, code }, { onSuccess: onDone })}
        />
        <div className={`${panel} md:flex md:flex-1`}>
          <h2 className="shrink-0 border-b border-line px-4 py-3 font-semibold">Latest</h2>
          <div className={panelScroll}>
            {latest.length === 0 && <p className="p-4 text-ink-soft">Nobody has been let in yet.</p>}
            <ul className="divide-y divide-line">
              {latest.map((person) => (
                <li key={person.id} className="flex items-center justify-between gap-4 px-4 py-3 text-sm">
                  <div className="min-w-0">
                    <p className="font-medium wrap-break-word">{person.name}</p>
                    {person.people > 1 && <p className="text-ink-soft">Up to {person.people} people</p>}
                  </div>
                  <span className="shrink-0 text-ink-soft tabular-nums">{formatTime(person.checkedInAt)}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
