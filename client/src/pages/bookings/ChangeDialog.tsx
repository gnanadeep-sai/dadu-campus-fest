import type { CalendarBooking, ClubWishes as Wishes, Placed, Venue } from "@fest/shared";
import { type FormEvent, useState } from "react";
import { Dialog } from "../../components/Dialog";
import { field, mainButton, plainButton } from "../../components/styles";
import { formatDay, formatMinutes, formatTime, startsBetween } from "../../lib/time";
import { ClubWishes, roomsFor } from "./ClubWishes";
import { NoteField } from "./NoteDialog";

export type Place = Pick<Placed, "venue" | "startsAt" | "endsAt">;

interface ChangeDialogProps {
  place?: Place; // missing for a request that has no room yet
  request: Wishes;
  venues: Venue[];
  others: CalendarBooking[]; // everything that takes a room: booked, blocked, or in the draft
  note?: string; // for the club. Missing when it is not being approved right now
  onSave: (place: Place, note: string) => void;
  onLeaveOut?: () => void;
  onClose: () => void;
}

// Picks a room and time the club accepts: for a booking of the draft, a request that got no room, or an approved booking.
export function ChangeDialog({ place, request, venues, others, note: savedNote, onSave, onLeaveOut, onClose }: ChangeDialogProps) {
  const { minMinutes, maxMinutes, earliestStart, latestEnd, choices, anyRoom } = request;
  const rooms = roomsFor(request, venues);
  const [minutes, setMinutes] = useState(place ? (Date.parse(place.endsAt) - Date.parse(place.startsAt)) / 60_000 : minMinutes);
  // Without a place, begin with a room that has a free time.
  const [venueId, setVenueId] = useState(() => place?.venue.id ?? (rooms.find(({ id }) => hasFreeTime(id)) ?? rooms[0])?.id ?? "");
  const [note, setNote] = useState(savedNote ?? "");
  const [startsAt, setStartsAt] = useState(place?.startsAt ?? "");

  const lengths = Array.from({ length: (maxMinutes - minMinutes) / 30 + 1 }, (_, i) => minMinutes + i * 30);
  const starts = startsIn(venueId);
  const start = starts.includes(startsAt) ? startsAt : ""; // another room or duration can rule it out
  const clash = start ? clashAt(venueId, start) : undefined;
  const nothingFree = !rooms.some(({ id }) => hasFreeTime(id));
  const venue = venues.find(({ id }) => id === venueId);

  // The starts the club accepts in a room, free or not.
  function startsIn(room: string) {
    return startsBetween(earliestStart, latestEnd, minutes).filter(
      (one) =>
        Date.parse(one) > Date.now() &&
        (anyRoom || choices.some((choice) => choice.venueId === room && (choice.startsAt === null || choice.startsAt === one))),
    );
  }
  function endOf(from: string) {
    return new Date(Date.parse(from) + minutes * 60_000).toISOString();
  }
  function clashAt(room: string, from: string) {
    return findClash({ venueId: room, startsAt: from, endsAt: endOf(from) }, others);
  }
  function hasFreeTime(room: string) {
    return startsIn(room).some((one) => !clashAt(room, one));
  }

  function handleSubmit(event: FormEvent, close: () => void) {
    event.preventDefault();
    if (!venue || !start || clash) return;
    onSave({ venue, startsAt: start, endsAt: endOf(start) }, note);
    close();
  }

  return (
    <Dialog title={`${place ? "Edit" : "Place"} "${request.purpose}"`} onClose={onClose}>
      {(close, cancel) => (
        <form onSubmit={(event) => handleSubmit(event, close)} className="mt-2 space-y-4 text-sm">
          <ClubWishes
            request={request}
            onUse={(choice) => {
              setVenueId(choice.venueId);
              if (choice.startsAt) setStartsAt(choice.startsAt);
            }}
          />
          <label className="block font-medium">
            Room
            <select value={venueId} onChange={(event) => setVenueId(event.target.value)} className={`${field} font-normal`}>
              {rooms.map((room) => (
                <option key={room.id} value={room.id}>
                  {room.name} ({room.capacity.toLocaleString("en-IN")} people){!hasFreeTime(room.id) && ", no free time"}
                </option>
              ))}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block font-medium">
              Start
              <select required value={start} onChange={(event) => setStartsAt(event.target.value)} className={`${field} font-normal`}>
                {!start && <option value="">Choose a start</option>}
                {starts.map((one) => {
                  const isTaken = clashAt(venueId, one) !== undefined;
                  return (
                    <option key={one} value={one} disabled={isTaken}>
                      {formatTime(one)}, {formatDay(one)}
                      {isTaken && " (taken)"}
                    </option>
                  );
                })}
              </select>
            </label>
            <label className="block font-medium">
              Duration
              <select value={minutes} onChange={(event) => setMinutes(Number(event.target.value))} className={`${field} font-normal`}>
                {lengths.map((one) => (
                  <option key={one} value={one}>
                    {formatMinutes(one)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {nothingFree && !clash && (
            <p role="alert" className="text-danger-ink">
              No room this club accepts is free for {formatMinutes(minutes)}. Move or leave out another booking first.
            </p>
          )}
          {clash && (
            <p role="alert" className="text-danger-ink">
              {clash.status === "blocked" ? "The room is blocked at that time" : `"${clash.purpose}" has this room at that time`}. Choose
              another room or start.
            </p>
          )}
          {savedNote !== undefined && <NoteField requester={request.requestedBy.name} value={note} onText={setNote} />}
          <div className="flex flex-wrap justify-end gap-2 text-base">
            {onLeaveOut && (
              <button
                type="button"
                onClick={() => {
                  onLeaveOut();
                  close();
                }}
                className={`${plainButton} mr-auto`}
              >
                Leave out
              </button>
            )}
            <button type="button" onClick={cancel} className={plainButton}>
              Cancel
            </button>
            <button type="submit" disabled={!start || clash !== undefined} className={mainButton}>
              {place ? "Save" : "Place"}
            </button>
          </div>
        </form>
      )}
    </Dialog>
  );
}

export function findClash(place: Pick<CalendarBooking, "venueId" | "startsAt" | "endsAt">, others: CalendarBooking[]) {
  return others.find(
    ({ venueId, startsAt, endsAt }) =>
      venueId === place.venueId &&
      Date.parse(startsAt) < Date.parse(place.endsAt) &&
      Date.parse(place.startsAt) < Date.parse(endsAt),
  );
}
