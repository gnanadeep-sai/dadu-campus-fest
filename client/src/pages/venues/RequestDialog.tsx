import type { BookingRules, CalendarBooking, CurrentUser, Venue } from "@fest/shared";
import { useState } from "react";
import { Dialog } from "../../components/Dialog";
import { mainButton, plainButton } from "../../components/styles";
import { useOwnEvents } from "../../lib/events";
import { EventDialog } from "../events/EventDialog";
import { NormalForm } from "./NormalForm";
import { RequestForm } from "./RequestForm";

interface RequestDialogProps {
  user: CurrentUser;
  event?: { id: string; name: string }; // when it was opened from an event
  venues: Venue[];
  bookings: CalendarBooking[];
  wanted: { venueId: string; startsAt: string } | null; // the free time they clicked on
  startsAt: Date; // a suggestion, which can be changed in the form
  times: BookingRules;
  onClose: () => void;
  onSent: () => void;
}

export function RequestDialog({ user, event, onClose, onSent, bookings, ...form }: RequestDialogProps) {
  const { flexible } = form.times;
  const [adding, setAdding] = useState(false);
  const [added, setAdded] = useState<{ id: string; name: string } | null>(null);
  const own = useOwnEvents();
  const chosen = event ?? added;
  const events = chosen ? [chosen] : own.data?.filter(({ cancelled, room }) => !cancelled && room.state !== "booked" && room.state !== "waiting");

  // A room is always for an event. After adding one, the request goes on where it was.
  if (adding) return <EventDialog user={user} onAdded={setAdded} onClose={() => setAdding(false)} />;
  return (
    <Dialog title={chosen ? `Request a room for ${chosen.name}` : "Request a room"} wide onClose={onClose}>
      {(close, cancel) => {
        const actions = {
          cancel,
          onSent: () => {
            onSent();
            close();
          },
        };
        if (!events || events.length === 0) {
          return (
            <>
              <p role="status" className="mt-3 text-sm">
                {events ? "A room is always for one of your events, and none of them needs a room. Add an event first, then go on with the room." : own.isError ? "Could not load your events. Please try again." : "Loading…"}
              </p>
              <div className="mt-5 flex justify-end gap-2">
                <button type="button" onClick={close} className={plainButton}>
                  Close
                </button>
                {events && user.permissions.canManageEvents && (
                  <button type="button" onClick={() => setAdding(true)} className={mainButton}>
                    Add an event
                  </button>
                )}
              </div>
            </>
          );
        }
        const shared = { ...form, ...actions, events, ...(chosen && { eventId: chosen.id }) };
        return (
          <>
            <p className="mt-1 text-sm text-ink-soft">
              {flexible
                ? "Say what works for you, and a coordinator finds you a room and a time."
                : "Choose a room and a time, and a coordinator approves or rejects your request."}
            </p>
            {flexible ? <RequestForm {...shared} /> : <NormalForm {...shared} bookings={bookings} />}
          </>
        );
      }}
    </Dialog>
  );
}
