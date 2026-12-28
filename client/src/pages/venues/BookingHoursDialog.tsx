import type { BookingWindow } from "@fest/shared";
import { useState } from "react";
import { Dialog } from "../../components/Dialog";
import { fromMoment, MomentFields, toMoment } from "../../components/MomentFields";
import { mainButton, plainButton } from "../../components/styles";
import { useSaveWindow } from "../../lib/bookings";

// For admins: the first and last moment that rooms can be booked.
export function BookingHoursDialog({ times, onClose }: { times: BookingWindow; onClose: () => void }) {
  const [opens, setOpens] = useState(() => toMoment(new Date(times.opensAt)));
  const [closes, setCloses] = useState(() => toMoment(new Date(times.closesAt)));
  const save = useSaveWindow();

  return (
    <Dialog title="Booking hours of the fest" nothingToLose={save.isSuccess} onClose={onClose}>
      {(close, cancel) =>
        save.data && save.data.bookingsOutside > 0 ? (
          <div className="mt-3 text-sm">
            <p role="status">
              Saved. {save.data.bookingsOutside} existing {save.data.bookingsOutside === 1 ? "booking is" : "bookings are"}{" "}
              partly or fully outside these times. They were kept, so check them on the Bookings page.
            </p>
            <div className="mt-4 flex justify-end">
              <button type="button" onClick={close} className={mainButton}>
                Done
              </button>
            </div>
          </div>
        ) : (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              save.mutate(
                { opensAt: fromMoment(opens), closesAt: fromMoment(closes) },
                { onSuccess: ({ bookingsOutside }) => bookingsOutside === 0 && close() },
              );
            }}
            className="mt-3 space-y-4 text-sm"
          >
            <p className="text-ink-soft">Rooms can only be requested between these times.</p>
            <MomentFields name="Start" value={opens} onChange={setOpens} />
            <MomentFields name="End" value={closes} onChange={setCloses} />
            {save.isError && (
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
        )
      }
    </Dialog>
  );
}
