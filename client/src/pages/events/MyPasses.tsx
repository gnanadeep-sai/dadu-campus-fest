import { formatRupees } from "@fest/shared";
import { useState } from "react";
import { mainButton, rowOpener, toolbarButton } from "../../components/styles";
import { usePasses } from "../../lib/passes";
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
  if (data.length === 0) return <p className="p-4 text-ink-soft">No passes yet. Pick an event in the schedule to get one.</p>;
  return (
    <>
      <ul className="divide-y divide-line">
        {data.map((pass) => {
          const over = pass.event.endsAt !== null && Date.parse(pass.event.endsAt) <= Date.now();
          return (
            <li key={pass.id} className="relative flex items-center justify-between gap-4 px-4 py-3 text-sm hover:bg-subtle">
              <div className="min-w-0">
                <h2 className="text-base font-semibold wrap-break-word">
                  <button type="button" aria-haspopup="dialog" onClick={() => setOpened(pass.id)} className={rowOpener}>
                    {pass.event.name}
                  </button>
                </h2>
                <p className="text-ink-soft">
                  {pass.cancelled ? pass.event.organiser : formatPlace(pass.event)}
                  {pass.people > 1 && ` · ${pass.people} people`}
                </p>
                {pass.paidPaise > 0 && (
                  <p className="text-ink-soft">
                    {pass.cancelled ? `${formatRupees(pass.paidPaise)} is back in your wallet` : `Paid ${formatRupees(pass.paidPaise)}`}
                  </p>
                )}
              </div>
              {pass.checkedInAt ? (
                <Badge look="good" label="Used" />
              ) : pass.cancelled ? (
                <Badge look="bad" label="Cancelled" />
              ) : over ? (
                <Badge look="quiet" label="Over" />
              ) : (
                <button type="button" onClick={() => setShown(pass.event.id)} className={`${toolbarButton} relative`}>
                  Show pass
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {opened && <DetailsDialog list={data} first={opened} onClose={() => setOpened(null)} />}
      {shown && <PassDialog eventId={shown} onClose={() => setShown(null)} />}
    </>
  );
}
