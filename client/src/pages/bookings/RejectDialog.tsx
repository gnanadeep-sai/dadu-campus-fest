import type { Booking } from "@fest/shared";
import { useState } from "react";
import { Dialog } from "../../components/Dialog";
import { field, plainButton } from "../../components/styles";

interface RejectDialogProps {
  booking: Booking;
  onClose: () => void;
  onReject: (reason: string) => void;
}

export function RejectDialog({ booking, onClose, onReject }: RejectDialogProps) {
  const [reason, setReason] = useState("");
  return (
    <Dialog title={`Reject "${booking.purpose}"?`} onClose={onClose}>
      {(close) => (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            onReject(reason);
            close();
          }}
          className="mt-3"
        >
          <label className="block text-sm font-medium">
            Reason <span className="font-normal text-ink-soft">({booking.requestedBy.name} will see this)</span>
            <textarea
              rows={3}
              required
              minLength={3}
              maxLength={300}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              className={`${field} font-normal`}
            />
          </label>
          <div className="mt-4 flex justify-end gap-2">
            <button type="button" onClick={close} className={plainButton}>
              Cancel
            </button>
            <button
              type="submit"
              disabled={reason.trim().length < 3}
              className="rounded-md bg-danger px-4 py-2 font-medium text-white hover:bg-danger-hover disabled:opacity-50"
            >
              Reject
            </button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
