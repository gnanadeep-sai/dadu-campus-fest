import { useState } from "react";
import { Dialog } from "../../components/Dialog";
import { field, plainButton } from "../../components/styles";

interface RejectDialogProps {
  purpose: string;
  requester: string;
  onClose: () => void;
  onReject: (reason: string) => void;
}

export function RejectDialog({ purpose, requester, onClose, onReject }: RejectDialogProps) {
  const [reason, setReason] = useState("");
  return (
    <Dialog title={`Reject "${purpose}"?`} onClose={onClose}>
      {(close, cancel) => (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            onReject(reason);
            close();
          }}
          className="mt-3"
        >
          <label className="block text-sm font-medium">
            Reason <span className="font-normal text-ink-soft">({requester} will see this)</span>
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
            <button type="button" onClick={cancel} className={plainButton}>
              Cancel
            </button>
            <button
              type="submit"
              disabled={reason.trim().length < 3}
              className="rounded-md bg-danger px-4 py-2 font-semibold text-white hover:bg-danger-hover disabled:opacity-50"
            >
              Reject
            </button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
