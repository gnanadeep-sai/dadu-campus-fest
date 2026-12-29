import { LIMITS } from "@fest/shared";
import { useState } from "react";
import { Dialog } from "../../components/Dialog";
import { plainButton } from "../../components/styles";
import { TextBox } from "../../components/TextBox";

interface ReasonDialogProps {
  action: "Reject" | "Delete" | "Revoke";
  purpose: string;
  requester: string;
  onClose: () => void;
  onAgree: (reason: string) => void;
}

const titles = {
  Reject: (what: string) => `Reject "${what}"?`,
  Delete: (what: string) => `Delete the booking for "${what}"?`,
  Revoke: (guest: string) => `Revoke the QR of ${guest}?`,
};

// Asks for the reason before saying no, or taking back a yes.
export function ReasonDialog({ action, purpose, requester, onClose, onAgree }: ReasonDialogProps) {
  const [reason, setReason] = useState("");
  return (
    <Dialog title={titles[action](purpose)} onClose={onClose}>
      {(close, cancel) => (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            onAgree(reason);
            close();
          }}
          className="mt-3"
        >
          <label className="block text-sm font-medium">
            Reason <span className="font-normal text-ink-soft">({requester} will see this)</span>
            <TextBox lines={3} required minLength={3} limit={LIMITS.rejectionReason} value={reason} onText={setReason} />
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
              {action}
            </button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
