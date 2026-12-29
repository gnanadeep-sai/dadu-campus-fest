import { formatRupees } from "@fest/shared";
import { useState } from "react";
import { Link } from "react-router";
import { mainButton, rowOpener, toolbarButton } from "../../components/styles";
import { byEvent, usePasses } from "../../lib/passes";
import { formatPlace } from "../../lib/time";
import { Badge } from "../bookings/Badge";
import { DetailsDialog } from "./DetailsDialog";
import { PassDialog } from "./PassDialog";

export function MyPasses() {
  const { data, isError, refetch } = usePasses();
  const [shown, setShown] = useState<string | null>(null);
  const [opened, setOpened] = useState<string | null>(null);

  if (!data) {
    return isError ? (
      <div role="alert" className="p-4">
        <p>Could not load your passes.</p>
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
  if (data.length === 0) {
    return (
      <div className="p-4">
        <p className="mb-3 text-ink-soft">No passes yet. Pick an event to get one.</p>
        <Link to="/events" className={`${mainButton} inline-block`}>
          See the schedule
        </Link>
      </div>
    );
  }
  const events = byEvent(data);
  return (
    <>
      <ul className="divide-y divide-line">
        {events.map(({ id, event, cancelled, passes }) => {
          const over = event.endsAt !== null && Date.parse(event.endsAt) <= Date.now();
          const people = Math.max(...passes.map((pass) => pass.people));
          const used = passes.filter((pass) => pass.checkedInAt).length;
          const paidPaise = passes.reduce((sum, pass) => sum + pass.paidPaise, 0);
          const facts = [
            cancelled ? event.organiser : formatPlace(event),
            passes.length > 1 && `${passes.length} passes`,
            people > 1 && `${passes.length > 1 ? "each " : ""}for up to ${people} people`,
            used > 0 && used < passes.length && `${used} used`,
          ];
          return (
            <li key={id} className="relative flex items-center justify-between gap-4 px-4 py-3 text-sm hover:bg-subtle">
              <div className="min-w-0">
                <h2 className="text-base font-semibold wrap-break-word">
                  <button type="button" aria-haspopup="dialog" onClick={() => setOpened(id)} className={rowOpener}>
                    {event.name}
                  </button>
                </h2>
                <p className="text-ink-soft">{facts.filter(Boolean).join(" · ")}</p>
                {paidPaise > 0 && (
                  <p className="text-ink-soft">{cancelled ? `${formatRupees(paidPaise)} is back in your wallet` : `Paid ${formatRupees(paidPaise)}`}</p>
                )}
              </div>
              {used === passes.length ? (
                <Badge look="good" label="Used" />
              ) : cancelled ? (
                <Badge look="bad" label="Cancelled" />
              ) : over ? (
                <Badge look="quiet" label="Over" />
              ) : (
                <button type="button" onClick={() => setShown(id)} className={`${toolbarButton} relative`}>
                  {passes.length > 1 ? "Show passes" : "Show pass"}
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {opened && <DetailsDialog list={events} first={opened} onClose={() => setOpened(null)} />}
      {shown && <PassDialog eventId={shown} onClose={() => setShown(null)} />}
    </>
  );
}
