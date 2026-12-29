import type { BookingWindow, CalendarBooking, Venue } from "@fest/shared";
import { type FormEvent, useState } from "react";
import { fromMoment, MomentFields, toMoment } from "../../components/MomentFields";
import { field, mainButton, plainButton } from "../../components/styles";
import { useRequestRoom } from "../../lib/bookings";
import { dayOf, formatRange, HOUR } from "../../lib/time";
import { type About, type AboutEvent, AboutFields } from "./AboutFields";

interface NormalFormProps {
  events: AboutEvent[];
  eventId?: string; // chosen already
  venues: Venue[];
  bookings: CalendarBooking[];
  wanted: { venueId: string } | null;
  startsAt: Date;
  times: BookingWindow;
  cancel: () => void;
  onSent: () => void;
}

// One exact room and time.
export function NormalForm({ events, eventId, venues, bookings, wanted, startsAt, times, cancel, onSent }: NormalFormProps) {
  const closesAt = new Date(times.closesAt);
  const [about, setAbout] = useState<About>({ eventId: eventId ?? events[0]?.id ?? "", headcount: "", requirements: "" });
  const [venueId, setVenueId] = useState(wanted?.venueId ?? venues[0]?.id ?? "");
  const [starts, setStarts] = useState(() => toMoment(startsAt));
  const [ends, setEnds] = useState(() => toMoment(new Date(Math.min(startsAt.getTime() + 2 * HOUR, closesAt.getTime()))));
  const request = useRequestRoom();

  const venue = venues.find(({ id }) => id === venueId);
  const tooSmall = venue !== undefined && Number(about.headcount) > venue.capacity;
  const complete = starts.time && ends.time; // an emptied time box is not a moment
  const taken = complete
    ? bookings.filter(
        (one) =>
          one.venueId === venueId &&
          one.status !== "pending" &&
          Date.parse(one.startsAt) < Date.parse(fromMoment(ends)) &&
          Date.parse(one.endsAt) > Date.parse(fromMoment(starts)),
      )
    : [];
  const limits = { min: dayOf(new Date(times.opensAt)), max: dayOf(closesAt) };

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    request.mutate(
      { ...about, headcount: Number(about.headcount), venueId, startsAt: fromMoment(starts), endsAt: fromMoment(ends) },
      { onSuccess: onSent },
    );
  }

  return (
    <form onSubmit={handleSubmit} className="mt-4 text-sm [&_input:not([type=date])]:h-10 [&_select]:h-10">
      <div className="grid gap-x-8 gap-y-4 md:grid-cols-2">
        <div className="min-w-0 space-y-4">
          <AboutFields isChosen={eventId !== undefined} events={events} value={about} onChange={setAbout} />
        </div>
        <div className="min-w-0 space-y-4">
          <label className="block font-medium">
            Room
            <select value={venueId} onChange={(event) => setVenueId(event.target.value)} className={`${field} font-normal`}>
              {venues.map(({ id, name, capacity }) => (
                <option key={id} value={id}>
                  {name} ({capacity.toLocaleString("en-IN")} people)
                </option>
              ))}
            </select>
          </label>
          <MomentFields name="Start" value={starts} onChange={setStarts} {...limits} />
          <MomentFields name="End" value={ends} onChange={setEnds} {...limits} />
          <div aria-live="polite" className="space-y-1 text-danger-ink">
            {tooSmall && (
              <p>
                {venue.name} holds only {venue.capacity.toLocaleString("en-IN")} people.
              </p>
            )}
            {taken.map((one) => (
              <p key={one.id}>
                Already {one.status === "blocked" ? "blocked" : "booked"}: {formatRange(one.startsAt, one.endsAt)}
              </p>
            ))}
          </div>
        </div>
      </div>
      {request.error && (
        <p role="alert" className="mt-4 text-danger-ink">
          {request.error.message}
        </p>
      )}
      <div className="mt-4 flex justify-end gap-2 text-base">
        <button type="button" onClick={cancel} className={plainButton}>
          Cancel
        </button>
        <button type="submit" disabled={request.isPending || tooSmall || taken.length > 0} className={mainButton}>
          {request.isPending ? "Sending…" : "Send request"}
        </button>
      </div>
    </form>
  );
}
