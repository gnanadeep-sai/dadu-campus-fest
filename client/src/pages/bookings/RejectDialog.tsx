import { LIMITS } from "@fest/shared";
import { useState } from "react";
import { Dialog } from "../../components/Dialog";
import { plainButton } from "../../components/styles";
import { TextBox } from "../../components/TextBox";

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
              Reject
            </button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
