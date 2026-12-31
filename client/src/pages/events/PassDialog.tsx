import { formatRupees } from "@fest/shared";
import { useState } from "react";
import { Link } from "react-router";
import { Dialog } from "../../components/Dialog";
import { FromTick, type TickAt } from "../../components/FromTick";
import { PassCode } from "../../components/PassCode";
import { Phones } from "../../components/Phones";
import { SideArrows } from "../../components/SideArrows";
import { mainButton } from "../../components/styles";
import { Ticket } from "../../components/Ticket";
import { usePasses } from "../../lib/passes";
import { formatPlace } from "../../lib/time";

// All passes someone has for an event, one at a time, starting with "first" or else with one that was
// not used yet. "saysWhere" is for opening it outside "My passes", where people would not know how to find it again.
export function PassDialog({ eventId, first, tickAt, saysWhere, onClose }: { eventId: string; first?: string; tickAt?: TickAt; saysWhere?: boolean; onClose: () => void }) {
  const { data, isError } = usePasses(true);
  const [open, setOpen] = useState(first);
  const passes = data?.filter(({ event }) => event.id === eventId) ?? [];
  // Remembered, so a pass that is scanned now says "You're in" and does not jump to the next one.
  const start = passes.find(({ checkedInAt }) => !checkedInAt) ?? passes[0];
  if (!open && start) setOpen(start.id);
  const place = passes.findIndex(({ id }) => id === open);
  const pass = passes[place];
  const previous = passes[place - 1]?.id;
  const next = pass && passes[place + 1]?.id;
  return (
    <Dialog
      title={passes.length > 1 ? `Pass ${place + 1} of ${passes.length}` : "Your pass"}
      around={passes.length > 1 && <SideArrows onPrevious={previous ? () => setOpen(previous) : undefined} onNext={next ? () => setOpen(next) : undefined} />}
      onClose={onClose}
    >
      {(close) => (
        <>
          {pass ? (
            <>
              <FromTick from={tickAt}>
                <Ticket
                  top={
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0">
                        <p className="text-lg font-semibold wrap-break-word">{pass.event.name}</p>
                        <p className="mt-0.5 text-sm text-white/85">{formatPlace(pass.event)}</p>
                      </div>
                      <p className="shrink-0 text-2xl leading-7 font-bold tabular-nums">{pass.paidPaise > 0 ? formatRupees(pass.paidPaise) : "Free"}</p>
                    </div>
                  }
                >
                  {pass.cancelled ? <p className="text-center font-medium text-danger-ink">This event was cancelled.</p> : <PassCode {...pass} />}
                </Ticket>
              </FromTick>
              {pass.event.phones.length > 0 && (
                <p className="mt-4 text-center text-sm text-ink-soft">
                  Contact: <Phones phones={pass.event.phones} />
                </p>
              )}
              {saysWhere && (
                <p className="mt-2 text-center text-sm text-ink-soft">
                  You can find your passes under{" "}
                  <Link to="/events/passes" className="font-medium text-brand-ink hover:underline">
                    My passes
                  </Link>
                  .
                </p>
              )}
            </>
          ) : (
            <p role="status" className="mt-4">
              {isError ? "Could not load your pass. Check your connection." : "Loading…"}
            </p>
          )}
          <div className="mt-5 flex justify-end">
            <button type="button" onClick={close} className={mainButton}>
              Done
            </button>
          </div>
        </>
      )}
    </Dialog>
  );
}
