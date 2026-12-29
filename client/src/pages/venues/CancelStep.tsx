import type { InTheWay } from "@fest/shared";
import { plainButton } from "../../components/styles";
import { formatRange } from "../../lib/time";

interface CancelStepProps {
  inTheWay: InTheWay;
  action: string; // what happens after cancelling, such as "block"
  reason: string; // what the people who booked will read
  isPending?: boolean;
  onBack: () => void;
  onAgree: () => void;
}

// The second step of blocking or deleting a room, only when it is taken: exactly what will be cancelled.
export function CancelStep({ inTheWay, action, reason, isPending, onBack, onAgree }: CancelStepProps) {
  const isOne = inTheWay.length === 1;
  const total = isOne ? "1 booking" : `${inTheWay.length} bookings`;
  return (
    <div className="mt-3 text-sm">
      <p role="status">
        {isOne ? "This booking is" : `These ${total} are`} in the way. If you continue, {isOne ? "it is" : "they are"} cancelled and the
        people who booked see the reason: “{reason}”.
      </p>
      <ul className="mt-3 max-h-64 divide-y divide-line overflow-y-auto rounded-md border border-line-strong">
        {inTheWay.map((booking) => (
          <li key={booking.id} className="px-3 py-2 wrap-break-word">
            <p>
              <span className="font-medium">{booking.venue}</span> · {booking.purpose}
            </p>
            <p className="text-ink-soft">
              {booking.requestedBy} · {formatRange(booking.startsAt, booking.endsAt)}
            </p>
          </li>
        ))}
      </ul>
      <div className="mt-4 flex justify-end gap-2 text-base">
        <button type="button" autoFocus onClick={onBack} className={plainButton}>
          Go back
        </button>
        <button type="button" disabled={isPending} onClick={onAgree} className="rounded-md bg-danger px-4 py-2 font-semibold text-white hover:bg-danger-hover disabled:opacity-50">
          Cancel {total} and {action}
        </button>
      </div>
    </div>
  );
}
