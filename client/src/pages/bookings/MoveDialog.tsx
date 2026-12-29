import type { Booking } from "@fest/shared";
import { Dialog } from "../../components/Dialog";
import { Loading } from "../../components/Loading";
import { useWishes } from "../../lib/allotment";
import { useCalendar } from "../../lib/bookings";
import { useVenues } from "../../lib/venues";
import { ChangeDialog, type Place } from "./ChangeDialog";

interface MoveDialogProps {
  booking: Booking;
  onSave: (place: Place) => void;
  onClose: () => void;
}

// Another room or time for an approved booking, within what the club asked for.
export function MoveDialog({ booking, onSave, onClose }: MoveDialogProps) {
  const wishes = useWishes(booking.id);
  const venues = useVenues();
  const calendar = useCalendar();
  if (!wishes.data || !venues.data || !calendar.data) {
    const retry = () => {
      wishes.refetch();
      venues.refetch();
      calendar.refetch();
    };
    return (
      <Dialog title={`Edit "${booking.purpose}"`} onClose={onClose}>
        {() => <Loading what="the booking" failed={wishes.isError || venues.isError || calendar.isError} onRetry={retry} />}
      </Dialog>
    );
  }
  return (
    <ChangeDialog
      place={booking}
      request={wishes.data}
      venues={venues.data}
      others={calendar.data.filter(({ id, status }) => id !== booking.id && status !== "pending")}
      onSave={onSave}
      onClose={onClose}
    />
  );
}
