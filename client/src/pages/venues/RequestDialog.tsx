import type { BookingRules, CalendarBooking, Venue } from "@fest/shared";
import { Link } from "react-router";
import { Dialog } from "../../components/Dialog";
import { mainButton, plainButton } from "../../components/styles";
import { useOwnEvents } from "../../lib/events";
import { NormalForm } from "./NormalForm";
import { RequestForm } from "./RequestForm";

interface RequestDialogProps {
  eventId?: string; // when it was opened from an event
  venues: Venue[];
  bookings: CalendarBooking[];
  wanted: { venueId: string; startsAt: string } | null; // the free time they clicked on
  startsAt: Date; // a suggestion, which can be changed in the form
  times: BookingRules;
  onClose: () => void;
  onSent: () => void;
}

export function RequestDialog({ onClose, onSent, bookings, ...form }: RequestDialogProps) {
  const { flexible } = form.times;
  const own = useOwnEvents();
  const events = own.data?.filter(({ cancelled, room }) => !cancelled && room.state !== "booked" && room.state !== "waiting");
  return (
    <Dialog title="Request a room" wide onClose={onClose}>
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
                {events ? "A room is always for one of your events, and none of them needs a room. Add an event first." : own.isError ? "Could not load your events. Please try again." : "Loading…"}
              </p>
              <div className="mt-5 flex justify-end gap-2">
                <button type="button" onClick={close} className={plainButton}>
                  Close
                </button>
                {events && (
                  <Link to="/events/mine" className={mainButton}>
                    My events
                  </Link>
                )}
              </div>
            </>
          );
        }
        return (
          <>
            <p className="mt-1 text-sm text-ink-soft">
              {flexible
                ? "Say what works for you, and a coordinator finds you a room and a time."
                : "Choose a room and a time, and a coordinator approves or rejects your request."}
            </p>
            {flexible ? <RequestForm {...form} events={events} {...actions} /> : <NormalForm {...form} events={events} bookings={bookings} {...actions} />}
          </>
        );
      }}
    </Dialog>
  );
}
