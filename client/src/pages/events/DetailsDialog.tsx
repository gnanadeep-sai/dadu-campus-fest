import type { ScheduledEvent } from "@fest/shared";
import { type ReactNode, useState } from "react";
import { MenuIcon, type menuIcons } from "../../components/icons";
import { Dialog } from "../../components/Dialog";
import { SideArrows } from "../../components/SideArrows";
import { plainButton } from "../../components/styles";
import { formatDay, formatTime } from "../../lib/time";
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

const PosterFact = ({ icon, large, small }: { icon: keyof typeof menuIcons; large: string; small: string | null }) => (
  <div className="flex min-w-0 gap-2.5">
    <span className="mt-1.5">
      <MenuIcon name={icon} />
    </span>
    <div className="min-w-0">
      <p className="text-xl font-bold wrap-break-word">{large}</p>
      {small && <p className="text-sm wrap-break-word text-white/85">{small}</p>}
    </div>
  </div>
);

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
  const { name, visibility, startsAt, endsAt, venue, organiser } = event;
  return (
    <Dialog
      title={name}
      poster={
        <div className="mt-5 flex flex-wrap gap-x-8 gap-y-3">
          <PosterFact icon="calendar" large={startsAt ? formatDay(startsAt) : "Time to be announced"} small={startsAt && endsAt ? `${formatTime(startsAt)} to ${formatTime(endsAt)}` : null} />
          <PosterFact icon="room" large={venue ?? "Room to be announced"} small={`by ${organiser}`} />
        </div>
      }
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
          <EventFacts event={event} passNote={passNote?.(event)} onPoster />
          <div className="mt-5 grid grid-cols-2 gap-2 [&>:last-child:nth-child(odd)]:col-span-2 sm:flex sm:flex-wrap sm:justify-end">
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
