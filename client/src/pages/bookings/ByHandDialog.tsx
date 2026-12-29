import type { Venue, WaitingRequest } from "@fest/shared";
import { type FormEvent, useState } from "react";
import { Dialog } from "../../components/Dialog";
import { field, mainButton, plainButton } from "../../components/styles";
import { useSetByHand } from "../../lib/allotment";
import { formatDay, formatMinutes, formatTime, startsBetween } from "../../lib/time";
import { ClubWishes, roomsFor } from "./ClubWishes";

const OPEN = ""; // left to the allotment

interface ByHandDialogProps {
  request: WaitingRequest;
  venues: Venue[];
  onClose: () => void;
}

// The coordinator decides the room, the start, the duration, or any mix of them.
export function ByHandDialog({ request, venues, onClose }: ByHandDialogProps) {
  const { id, purpose, minMinutes, maxMinutes, earliestStart, latestEnd, byHand } = request;
  const [venueId, setVenueId] = useState(byHand.venueId ?? OPEN);
  const [startsAt, setStartsAt] = useState(byHand.startsAt ?? OPEN);
  const [minutes, setMinutes] = useState(byHand.minutes?.toString() ?? OPEN);
  const save = useSetByHand();

  // Only what the club can use is offered. The server checks it again, together with the bookings.
  const rooms = roomsFor(request, venues);
  const starts = startsBetween(earliestStart, latestEnd, Number(minutes) || minMinutes);
  const lengths = Array.from({ length: (maxMinutes - minMinutes) / 30 + 1 }, (_, i) => minMinutes + i * 30);
  const start = starts.includes(startsAt) ? startsAt : OPEN; // a longer duration can rule out a late start

  function handleSubmit(event: FormEvent, close: () => void) {
    event.preventDefault();
    const nothing = !venueId && !start && !minutes;
    save.mutate(
      {
        id,
        priority: byHand.priority ?? (nothing ? null : 1),
        venueId: venueId || null,
        startsAt: start || null,
        minutes: Number(minutes) || null,
      },
      { onSuccess: close },
    );
  }

  return (
    <Dialog title={`Set "${purpose}" by hand`} onClose={onClose}>
      {(close, cancel) => (
        <form onSubmit={(event) => handleSubmit(event, close)} className="mt-2 space-y-4 text-sm">
          <ClubWishes
            request={request}
            onUse={(choice) => {
              setVenueId(choice.venueId);
              setStartsAt(choice.startsAt ?? OPEN);
            }}
          />
          <p className="text-ink-soft">Whatever you leave open is decided by the allotment, which tries these preferences first.</p>
          <label className="block font-medium">
            Room
            <select value={venueId} onChange={(event) => setVenueId(event.target.value)} className={`${field} font-normal`}>
              <option value={OPEN}>Leave open</option>
              {rooms.map((room) => (
                <option key={room.id} value={room.id}>
                  {room.name} ({room.capacity.toLocaleString("en-IN")} people)
                </option>
              ))}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block font-medium">
              Start
              <select value={start} onChange={(event) => setStartsAt(event.target.value)} className={`${field} font-normal`}>
                <option value={OPEN}>Leave open</option>
                {starts.map((one) => (
                  <option key={one} value={one}>
                    {formatTime(one)}, {formatDay(one)}
                  </option>
                ))}
              </select>
            </label>
            <label className="block font-medium">
              Duration
              <select value={minutes} onChange={(event) => setMinutes(event.target.value)} className={`${field} font-normal`}>
                <option value={OPEN}>Leave open</option>
                {lengths.map((one) => (
                  <option key={one} value={one}>
                    {formatMinutes(one)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {save.error && (
            <p role="alert" className="text-danger-ink">
              {save.error.message}
            </p>
          )}
          <div className="flex justify-end gap-2 text-base">
            <button type="button" onClick={cancel} className={plainButton}>
              Cancel
            </button>
            <button type="submit" disabled={save.isPending} className={mainButton}>
              {save.isPending ? "Saving…" : "Save"}
            </button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
