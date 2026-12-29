import { LIMITS } from "@fest/shared";
import { useState } from "react";
import { Dialog } from "../../components/Dialog";
import { mainButton, plainButton } from "../../components/styles";
import { TextBox } from "../../components/TextBox";

interface NoteDialogProps {
  purpose: string;
  requester: string;
  onClose: () => void;
  onApprove: (note: string) => void;
}

// Approves a request together with a note for its club.
export function NoteDialog({ purpose, requester, onClose, onApprove }: NoteDialogProps) {
  const [note, setNote] = useState("");
  return (
    <Dialog title={`Approve "${purpose}"?`} onClose={onClose}>
      {(close, cancel) => (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            onApprove(note);
            close();
          }}
          className="mt-3"
        >
          <NoteField requester={requester} value={note} onText={setNote} />
          <div className="mt-4 flex justify-end gap-2">
            <button type="button" onClick={cancel} className={plainButton}>
              Cancel
            </button>
            <button type="submit" className={mainButton}>
              Approve
            </button>
          </div>
        </form>
      )}
    </Dialog>
  );
}

// Also in the popup of a booking in the draft.
export function NoteField({ requester, value, onText }: { requester: string; value: string; onText: (note: string) => void }) {
  return (
    <label className="block text-sm font-medium">
      Note <span className="font-normal text-ink-soft">(optional, {requester} will see this)</span>
      <TextBox lines={2} limit={LIMITS.approvalNote} value={value} onText={onText} />
    </label>
  );
}
