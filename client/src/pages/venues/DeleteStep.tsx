import type { VenueUses } from "@fest/shared";
import { Loading } from "../../components/Loading";
import { Problem } from "../../components/Problem";
import { plainButton } from "../../components/styles";
import { formatRange } from "../../lib/time";
import { useDeleteVenue, useVenueUses } from "../../lib/venues";

const many = (total: number, one: string, more = `${one}s`) => `${total.toLocaleString("en-IN")} ${total === 1 ? one : more}`;

// Everything that goes with the room, in words.
function consequences({ inTheWay, blocks, flexible, onlyHere }: VenueUses): string[] {
  const waiting = inTheWay.filter((one) => one.waiting).length;
  const booked = inTheWay.length - waiting;
  const passes = inTheWay.reduce((sum, one) => sum + (one.waiting ? 0 : one.passes), 0);
  return [
    booked > 0 && `${many(booked, "booking is", "bookings are")} cancelled.`,
    passes > 0 && `${many(passes, "pass stays", "passes stay")} valid, but ${booked === 1 ? "its event has" : "their events have"} no room until the club gets another.`,
    waiting > 0 && `${many(waiting, "waiting request is", "waiting requests are")} rejected.`,
    onlyHere > 0 && `${many(onlyHere, "flexible request accepts", "flexible requests accept")} no other room, so ${onlyHere === 1 ? "it" : "they"} cannot be placed.`,
    flexible > onlyHere && `${many(flexible - onlyHere, "flexible request")} can only get another room.`,
    blocks > 0 && `${many(blocks, "blocked time is", "blocked times are")} removed.`,
  ].filter((line) => line !== false);
}

interface DeleteStepProps {
  venueId: string;
  onBack: () => void;
  onDeleted: () => void;
}

// The question before deleting a room, with what is lost.
export function DeleteStep({ venueId, onBack, onDeleted }: DeleteStepProps) {
  const uses = useVenueUses(venueId);
  const remove = useDeleteVenue(venueId);
  if (!uses.data) return <Loading what="its bookings" failed={uses.isError} onRetry={uses.refetch} />;
  const { inTheWay } = uses.data;
  const lines = consequences(uses.data);

  return (
    <div className="mt-3 text-sm">
      <Problem error={remove.error} />
      {remove.data?.deleted === false && (
        <p role="alert" className="mb-3 text-danger-ink">
          Someone booked this room just now, so nothing was deleted. Look at the list again.
        </p>
      )}
      {lines.length === 0 ? (
        <p>Nothing is booked or requested here.</p>
      ) : (
        <ul className="list-disc space-y-1 pl-5">
          {lines.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      )}
      {inTheWay.length > 0 && (
        <ul aria-label="Bookings and requests" className="mt-3 max-h-64 divide-y divide-line overflow-y-auto rounded-md border border-line-strong">
          {inTheWay.map((one) => (
            <li key={one.id} className="px-3 py-2 wrap-break-word">
              <p className="font-medium">{one.purpose}</p>
              <p className="text-ink-soft">
                {one.requestedBy} · {formatRange(one.startsAt, one.endsAt)} · {one.waiting ? "waiting" : one.passes === 0 ? "no passes" : many(one.passes, "pass", "passes")}
              </p>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-4 flex justify-end gap-2 text-base">
        <button type="button" autoFocus onClick={onBack} className={plainButton}>
          Go back
        </button>
        <button
          type="button"
          disabled={remove.isPending || uses.isFetching}
          onClick={() => remove.mutate(inTheWay.map(({ id }) => id), { onSuccess: ({ deleted }) => deleted && onDeleted() })}
          className="rounded-md bg-danger px-4 py-2 font-semibold text-white hover:bg-danger-hover disabled:opacity-50"
        >
          {remove.isPending ? "Deleting…" : "Delete room"}
        </button>
      </div>
    </div>
  );
}
