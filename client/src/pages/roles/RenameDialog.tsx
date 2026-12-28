import { LIMITS, type Member } from "@fest/shared";
import { useState } from "react";
import { Dialog } from "../../components/Dialog";
import { mainButton, plainButton } from "../../components/styles";
import { TextBox } from "../../components/TextBox";
import { useRename } from "../../lib/roles";

// For typos and rude names, because people cannot change their own.
export function RenameDialog({ member, onClose }: { member: Member; onClose: () => void }) {
  const [displayName, setDisplayName] = useState(member.displayName ?? "");
  const rename = useRename(member.id);
  const typed = displayName.trim();
  return (
    <Dialog title="Correct display name" onClose={onClose}>
      {(close, cancel) => (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            rename.mutate(typed, { onSuccess: close });
          }}
          className="mt-1"
        >
          <p className="text-sm wrap-anywhere text-ink-soft">{member.email}</p>
          <label className="mt-3 block text-sm font-medium">
            Display name
            <TextBox required limit={LIMITS.displayName} value={displayName} onText={setDisplayName} />
          </label>
          <p className="mt-2 text-sm text-ink-soft">It changes everywhere, also on past payments and events.</p>
          {rename.isError && (
            <p role="alert" className="mt-2 text-sm text-danger-ink">
              {rename.error.message}
            </p>
          )}
          <div className="mt-4 flex justify-end gap-2">
            <button type="button" onClick={cancel} className={plainButton}>
              Cancel
            </button>
            <button type="submit" disabled={!typed || typed === member.displayName || rename.isPending} className={mainButton}>
              {rename.isPending ? "Saving…" : "Save"}
            </button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
