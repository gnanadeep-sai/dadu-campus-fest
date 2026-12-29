import { LIMITS, type NewVenue, type Venue } from "@fest/shared";
import { type FormEvent, useState } from "react";
import { useConfirm } from "../../components/ConfirmDialog";
import { Dialog } from "../../components/Dialog";
import { field, mainButton, plainButton } from "../../components/styles";
import { TextBox } from "../../components/TextBox";
import { useAddVenue, useChangeVenue, useDeleteVenue } from "../../lib/venues";
import { CancelStep } from "./CancelStep";

export function AddVenueDialog({ onClose, onUpload }: { onClose: () => void; onUpload: () => void }) {
  const add = useAddVenue();
  return (
    <Dialog title="Add a room" onClose={onClose}>
      {(close, cancel) => (
        <>
          <VenueForm
            action="Add room"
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
  const remove = useDeleteVenue(venue.id);
  const confirm = useConfirm();
  const tooLarge = change.data?.bookingsTooLarge ?? 0;
  const inTheWay = remove.data?.deleted === false ? remove.data.inTheWay : [];
  const isDeleting = inTheWay.length > 0;

  function send(cancelIds: string[], close: () => void) {
    remove.mutate(cancelIds, { onSuccess: ({ deleted }) => deleted && close() });
  }

  async function askToDelete(close: () => void) {
    if (await confirm({ title: `Delete ${venue.name}?`, action: "Delete", danger: true })) send([], close);
  }

  return (
    <Dialog title={`${isDeleting ? "Delete" : "Edit"} ${venue.name}`} nothingToLose={tooLarge > 0 || isDeleting} onClose={onClose}>
      {(close, cancel) =>
        isDeleting ? (
          <CancelStep
            inTheWay={inTheWay}
            action="delete the room"
            reason="The room was deleted"
            isPending={remove.isPending}
            onBack={remove.reset}
            onAgree={() => send(inTheWay.map(({ id }) => id), close)}
          />
        ) : tooLarge > 0 ? (
          <div className="mt-3 text-sm">
            <p role="status">
              Saved. {tooLarge === 1 ? "1 booking has" : `${tooLarge} bookings have`} more people than now fit here. They were kept, so
              check them under Decided.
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
            isPending={change.isPending || remove.isPending}
            error={change.error?.message ?? remove.error?.message}
            onDelete={() => askToDelete(close)}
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
  onDelete?: () => void;
  cancel: () => void;
}

function VenueForm({ venue, action, isPending, error, onSubmit, onDelete, cancel }: VenueFormProps) {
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
        {onDelete && (
          <button type="button" disabled={isPending} onClick={onDelete} className="mr-auto rounded-md px-3 py-2 font-semibold text-danger-ink hover:bg-danger-tint disabled:opacity-50">
            Delete
          </button>
        )}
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
