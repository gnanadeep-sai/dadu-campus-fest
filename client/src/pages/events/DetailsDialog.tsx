import type { ScheduledEvent } from "@fest/shared";
import { type ReactNode, useState } from "react";
import { Dialog } from "../../components/Dialog";
import { SideArrows } from "../../components/SideArrows";
import { plainButton } from "../../components/styles";
import { Badge } from "../bookings/Badge";
import { EventFacts } from "./EventFacts";
import { ShareButton } from "./ShareButton";

interface DetailsDialogProps<E> {
  list: { id: string; event: E; cancelled?: boolean }[];
  first: string; // the id of the one to start with
  passNote?: (event: E) => string | null; // such as "12 left"
  action?: (event: E, close: () => void) => ReactNode; // the main button, which differs from page to page
  onClose: () => void;
}

// Everything visitors can know about an event, and a way to go on to the others in the list. It
// remembers by itself which one is open, so going on does not redraw the long list behind it.
export function DetailsDialog<E extends ScheduledEvent>({ list, first, passNote, action, onClose }: DetailsDialogProps<E>) {
  const [open, setOpen] = useState(first);
  const place = list.findIndex(({ id }) => id === open);
  const shown = list[place];
  if (!shown) return null; // it was taken off the list in the meantime
  const { event, cancelled } = shown;
  const previous = list[place - 1]?.id;
  const next = list[place + 1]?.id;
  const { name, visibility } = event;
  return (
    <Dialog
      title={name}
      around={<SideArrows onPrevious={previous ? () => setOpen(previous) : undefined} onNext={next ? () => setOpen(next) : undefined} />}
      onClose={onClose}
    >
      {(close) => (
        <>
          {(cancelled || visibility === "private") && (
            <div className="mt-2 flex gap-2">
              {cancelled && <Badge look="bad" label="Cancelled" />}
              {visibility === "private" && <Badge look="quiet" label="Private" />}
            </div>
          )}
          <EventFacts event={event} passNote={passNote?.(event)} />
          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <button type="button" onClick={close} className={plainButton}>
              Close
            </button>
            {visibility === "public" && !cancelled && <ShareButton key={open} event={event} />}
            {action?.(event, close)}
          </div>
        </>
      )}
    </Dialog>
  );
}
