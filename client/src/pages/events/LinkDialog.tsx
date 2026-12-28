import { useRef, useState } from "react";
import { Dialog } from "../../components/Dialog";
import { field, mainButton, plainButton } from "../../components/styles";
import { invitationLink } from "../../lib/events";

// The only time the link can be seen: the server keeps just its hash.
export function LinkDialog({ name, code, onClose }: { name: string; code: string; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const box = useRef<HTMLInputElement>(null);

  async function copy() {
    try {
      await navigator.clipboard.writeText(invitationLink(code));
      setCopied(true);
    } catch {
      box.current?.select(); // the browser said no, so make copying by hand easy
    }
  }

  return (
    <Dialog title={`Send this link to ${name}`} onClose={onClose}>
      {(close) => (
        <>
          <p className="mt-2 text-sm text-ink-soft">
            Anyone with the link can answer for them, so send it only to them. It is shown just this once, but you can make a new one.
          </p>
          <input ref={box} readOnly aria-label="Invitation link" value={invitationLink(code)} onFocus={(event) => event.target.select()} className={`${field} mt-4 text-sm`} />
          <div className="mt-5 flex justify-end gap-2">
            <button type="button" onClick={close} className={plainButton}>
              Close
            </button>
            <button type="button" onClick={copy} className={mainButton}>
              {copied ? "Copied" : "Copy link"}
            </button>
          </div>
        </>
      )}
    </Dialog>
  );
}
