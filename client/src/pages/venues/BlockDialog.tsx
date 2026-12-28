import type { BlockResult, BookingWindow, Venue } from "@fest/shared";
import { useState } from "react";
import { Dialog } from "../../components/Dialog";
import { fromMoment, MomentFields, toMoment } from "../../components/MomentFields";
import { field, mainButton, plainButton } from "../../components/styles";
import { useBlockRooms } from "../../lib/bookings";
import { dayOf, formatRange, HOUR } from "../../lib/time";

interface BlockDialogProps {
  venues: Venue[];
  startsAt: Date; // a suggestion, which can be changed in the form
  times: BookingWindow;
  onClose: () => void;
}

// For admins: closes one or more rooms for a time.
export function BlockDialog({ venues, startsAt, times, onClose }: BlockDialogProps) {
  const closesAt = new Date(times.closesAt);
  const [starts, setStarts] = useState(() => toMoment(startsAt));
  const [ends, setEnds] = useState(() => toMoment(new Date(Math.min(startsAt.getTime() + 2 * HOUR, closesAt.getTime()))));
  const [reason, setReason] = useState("");
  const [search, setSearch] = useState("");
  const [chosen, setChosen] = useState<string[]>([]);
  const block = useBlockRooms();

  const shown = venues.filter(({ name }) => name.toLowerCase().includes(search.trim().toLowerCase()));
  const allShown = shown.length > 0 && shown.every(({ id }) => chosen.includes(id));
  const limits = { min: dayOf(new Date(times.opensAt)), max: dayOf(closesAt) };

  // Approved bookings that would have to be cancelled. The server sends them back instead of blocking.
  const inTheWay = block.data?.blocked === false ? block.data.inTheWay : [];

  function send(cancelIds: string[], close: () => void) {
    block.mutate(
      { venueIds: chosen, startsAt: fromMoment(starts), endsAt: fromMoment(ends), reason, cancelIds },
      { onSuccess: ({ blocked }) => blocked && close() },
    );
  }

  function toggleShown() {
    const ids = shown.map(({ id }) => id);
    setChosen(allShown ? chosen.filter((id) => !ids.includes(id)) : [...new Set([...chosen, ...ids])]);
  }

  return (
    <Dialog title="Block rooms" onClose={onClose}>
      {(close, cancel) => inTheWay.length > 0 ? (
        <CancelStep
          inTheWay={inTheWay}
          reason={reason}
          onBack={block.reset}
          onAgree={() => send(inTheWay.map(({ id }) => id), close)}
        />
      ) : (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            send([], close);
          }}
          className="mt-3 space-y-4 text-sm"
        >
          <p className="text-ink-soft">Nobody can book a blocked room for that time.</p>
          <fieldset>
            <legend className="font-medium">
              Rooms <span className="font-normal text-ink-soft">({chosen.length} chosen)</span>
            </legend>
            <input
              type="search"
              aria-label="Search rooms"
              placeholder="Search rooms"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              // Enter would send the whole form, which is not what someone searching expects.
              onKeyDown={(event) => event.key === "Enter" && event.preventDefault()}
              className={field}
            />
            <div className="mt-2 max-h-44 overflow-y-auto rounded-md border border-line-strong">
              {shown.length === 0 ? (
                <p className="px-3 py-2">No room has that name.</p>
              ) : (
                <>
                  <label className="flex cursor-pointer items-center gap-3 border-b border-line px-3 py-1.5 font-medium hover:bg-subtle">
                    <input type="checkbox" checked={allShown} onChange={toggleShown} className="size-4 accent-tick" />
                    {search.trim() ? `All ${shown.length} found` : "All rooms"}
                  </label>
                  {shown.map(({ id, name, capacity }) => (
                    <label key={id} className="flex cursor-pointer items-center gap-3 px-3 py-1.5 hover:bg-subtle">
                      <input
                        type="checkbox"
                        checked={chosen.includes(id)}
                        onChange={() => setChosen(chosen.includes(id) ? chosen.filter((other) => other !== id) : [...chosen, id])}
                        className="size-4 shrink-0 accent-tick"
                      />
                      <span>
                        {name} <span className="text-ink-soft">({capacity.toLocaleString("en-IN")} pax)</span>
                      </span>
                    </label>
                  ))}
                </>
              )}
            </div>
          </fieldset>
          <MomentFields name="Start" value={starts} onChange={setStarts} {...limits} />
          <MomentFields name="End" value={ends} onChange={setEnds} {...limits} />
          <label className="block font-medium">
            Reason <span className="font-normal text-ink-soft">(everyone can see this)</span>
            <input
              required
              minLength={3}
              maxLength={100}
              placeholder="Maintenance"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              className={`${field} font-normal`}
            />
          </label>
          {block.isError && (
            <p role="alert" className="text-danger-ink">
              {block.error.message}
            </p>
          )}
          <div className="flex justify-end gap-2 text-base">
            <button type="button" onClick={cancel} className={plainButton}>
              Cancel
            </button>
            <button type="submit" disabled={chosen.length === 0 || block.isPending} className={mainButton}>
              {block.isPending ? "Blocking…" : chosen.length > 1 ? `Block ${chosen.length} rooms` : "Block"}
            </button>
          </div>
        </form>
      )}
    </Dialog>
  );
}

interface CancelStepProps {
  inTheWay: BlockResult["inTheWay"];
  reason: string;
  onBack: () => void;
  onAgree: () => void;
}

// The second step, only when rooms are already booked: exactly what will be cancelled.
function CancelStep({ inTheWay, reason, onBack, onAgree }: CancelStepProps) {
  const total = inTheWay.length === 1 ? "1 booking" : `${inTheWay.length} bookings`;
  return (
    <div className="mt-3 text-sm">
      <p role="status">
        {inTheWay.length === 1 ? "This approved booking is" : `These ${total} are approved and`} in the way. If you continue,{" "}
        {inTheWay.length === 1 ? "it is" : "they are"} cancelled and the people who booked see your reason: “{reason.trim()}”.
      </p>
      <ul className="mt-3 max-h-64 divide-y divide-line overflow-y-auto rounded-md border border-line-strong">
        {inTheWay.map((booking) => (
          <li key={booking.id} className="px-3 py-2 wrap-break-word">
            <p>
              <span className="font-medium">{booking.venue}</span> · {booking.purpose}
            </p>
            <p className="text-ink-soft">
              {booking.requestedBy} · {formatRange(booking.startsAt, booking.endsAt)}
            </p>
          </li>
        ))}
      </ul>
      <div className="mt-4 flex justify-end gap-2 text-base">
        <button type="button" autoFocus onClick={onBack} className={plainButton}>
          Go back
        </button>
        <button type="button" onClick={onAgree} className="rounded-md bg-danger px-4 py-2 font-semibold text-white hover:bg-danger-hover">
          Cancel {total} and block
        </button>
      </div>
    </div>
  );
}
