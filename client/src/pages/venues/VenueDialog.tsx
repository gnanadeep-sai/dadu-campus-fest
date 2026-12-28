import { LIMITS, type NewVenue, type Venue } from "@fest/shared";
import { type FormEvent, useState } from "react";
import { Dialog } from "../../components/Dialog";
import { field, mainButton, plainButton } from "../../components/styles";
import { TextBox } from "../../components/TextBox";
import { useAddVenue, useChangeVenue } from "../../lib/venues";

export function AddVenueDialog({ onClose, onUpload }: { onClose: () => void; onUpload: () => void }) {
  const add = useAddVenue();
  return (
    <Dialog title="Add a venue" onClose={onClose}>
      {(close, cancel) => (
        <>
          <VenueForm
            action="Add venue"
            isPending={add.isPending}
            error={add.error?.message}
            onSubmit={(venue) => add.mutate(venue, { onSuccess: close })}
            cancel={cancel}
          />
          <p className="mt-4 border-t border-line pt-4 text-sm text-ink-soft">
            Adding many?{" "}
            <button
              type="button"
              onClick={() => {
                close();
                onUpload();
              }}
              className="font-medium text-brand-ink hover:underline"
            >
              Upload a CSV file
            </button>
          </p>
        </>
      )}
    </Dialog>
  );
}

export function EditVenueDialog({ venue, onClose }: { venue: Venue; onClose: () => void }) {
  const change = useChangeVenue(venue.id);
  const tooLarge = change.data?.bookingsTooLarge ?? 0;
  return (
    <Dialog title={`Edit ${venue.name}`} nothingToLose={tooLarge > 0} onClose={onClose}>
      {(close, cancel) =>
        tooLarge > 0 ? (
          <div className="mt-3 text-sm">
            <p role="status">
              Saved. {tooLarge === 1 ? "1 booking has" : `${tooLarge} bookings have`} more people than now fit here. They were kept, so
              check them on the Bookings page.
            </p>
            <div className="mt-4 flex justify-end">
              <button type="button" onClick={close} className={mainButton}>
                Done
              </button>
            </div>
          </div>
        ) : (
          <VenueForm
            venue={venue}
            action="Save"
            isPending={change.isPending}
            error={change.error?.message}
            onSubmit={(wanted) => change.mutate(wanted, { onSuccess: ({ bookingsTooLarge }) => bookingsTooLarge === 0 && close() })}
            cancel={cancel}
          />
        )
      }
    </Dialog>
  );
}

interface VenueFormProps {
  venue?: Venue;
  action: string;
  isPending: boolean;
  error?: string;
  onSubmit: (venue: NewVenue) => void;
  cancel: () => void;
}

function VenueForm({ venue, action, isPending, error, onSubmit, cancel }: VenueFormProps) {
  const [name, setName] = useState(venue?.name ?? "");
  const [capacity, setCapacity] = useState(venue ? String(venue.capacity) : "");

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    onSubmit({ name, capacity: Number(capacity) });
  }

  return (
    <form onSubmit={handleSubmit} className="mt-3 space-y-4 text-sm">
      <label className="block font-medium">
        Name
        <TextBox required limit={LIMITS.venueName} placeholder="Seminar Hall" value={name} onText={setName} />
      </label>
      <label className="block font-medium">
        How many people fit?
        <input
          type="number"
          inputMode="numeric"
          required
          min={1}
          max={100_000}
          value={capacity}
          onChange={(event) => setCapacity(event.target.value)}
          className={`${field} font-normal`}
        />
      </label>
      {error && (
        <p role="alert" className="text-danger-ink">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2 text-base">
        <button type="button" onClick={cancel} className={plainButton}>
          Cancel
        </button>
        <button type="submit" disabled={isPending} className={mainButton}>
          {isPending ? "Saving…" : action}
        </button>
      </div>
    </form>
  );
}
