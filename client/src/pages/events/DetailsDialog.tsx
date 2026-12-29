import { formatRupees, type ScheduledEvent } from "@fest/shared";
import { type ReactNode, useState } from "react";
import { Dialog } from "../../components/Dialog";
import { Phones } from "../../components/Phones";
import { SideArrows } from "../../components/SideArrows";
import { plainButton } from "../../components/styles";
import { formatRange } from "../../lib/time";
import { Badge } from "../bookings/Badge";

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
  const { name, description, visibility, pricePaise, peoplePerPass, organiser, phones, venue, startsAt, endsAt } = event;
  const note = passNote?.(event);
  const facts: { label: string; value: ReactNode }[] = [
    { label: "When", value: startsAt && endsAt ? formatRange(startsAt, endsAt) : "To be announced" },
    { label: "Where", value: venue ?? "To be announced" },
    { label: "By", value: organiser },
    {
      label: "Pass",
      value: `${visibility === "private" ? "Only for people the club adds" : pricePaise > 0 ? formatRupees(pricePaise) : "Free"}${
        peoplePerPass > 1 ? `, for up to ${peoplePerPass} people together` : ""
      }${note ? ` · ${note}` : ""}`,
    },
    ...(phones.length > 0 ? [{ label: "Contact", value: <Phones phones={phones} /> }] : []),
  ];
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
          <p className={`mt-3 whitespace-pre-line wrap-break-word ${description ? "" : "text-ink-soft"}`}>{description ?? "No description yet."}</p>
          <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 border-t border-line pt-4 text-sm">
            {facts.map(({ label, value }) => (
              <div key={label} className="contents">
                <dt className="text-ink-soft">{label}</dt>
                <dd className="min-w-0 font-medium wrap-break-word">{value}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <button type="button" onClick={close} className={plainButton}>
              Close
            </button>
            {action?.(event, close)}
          </div>
        </>
      )}
    </Dialog>
  );
}
