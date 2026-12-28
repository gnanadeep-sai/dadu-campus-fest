import type { AddMemberResult } from "@fest/shared";
import { type FormEvent, useState } from "react";
import { Dialog } from "../../components/Dialog";
import { field, mainButton, plainButton } from "../../components/styles";
import { type EventList, useAddByEmail } from "../../lib/events";

const texts: Record<EventList, { title: string; about: string }> = {
  people: { title: "Add people", about: "Each person gets a pass, and sees this event in their schedule. For people without an account, use Guests." },
  helpers: { title: "Add people who help scan", about: "They can scan passes for this event only, and see it under Events, Check-in." },
};

// Adds several people at once. Good emails go through even when others have mistakes.
export function EmailsDialog({ eventId, list, onClose }: { eventId: string; list: EventList; onClose: () => void }) {
  const [typed, setTyped] = useState("");
  const [failed, setFailed] = useState<AddMemberResult[]>([]);
  const add = useAddByEmail(eventId, list);
  const emails = typed.split(/[\s,;]+/).filter(Boolean);
  const { title, about } = texts[list];

  function submit(event: FormEvent, close: () => void) {
    event.preventDefault();
    add.mutate(emails, {
      onSuccess: (results) => {
        const wrong = results.filter(({ status }) => status === "failed");
        if (wrong.length === 0) return close();
        setFailed(wrong);
        setTyped(wrong.map(({ email }) => email).join("\n")); // what is left to correct
      },
    });
  }

  return (
    <Dialog title={title} onClose={onClose}>
      {(close, cancel) => (
        <form onSubmit={(event) => submit(event, close)} className="mt-2 space-y-4 text-sm">
          <p className="text-ink-soft">{about}</p>
          <label className="block font-medium">
            Emails <span className="font-normal text-ink-soft">(one per line, or with commas)</span>
            <textarea required rows={4} spellCheck={false} value={typed} onChange={(event) => setTyped(event.target.value)} className={`${field} font-normal`} />
          </label>
          {add.isError && (
            <p role="alert" className="text-danger-ink">
              {add.error.message}
            </p>
          )}
          {failed.length > 0 && (
            <div role="alert" className="max-h-40 overflow-y-auto text-danger-ink">
              <p className="font-medium">Not added:</p>
              <ul>
                {failed.map(({ email, message }) => (
                  <li key={email} className="wrap-anywhere">
                    {email}: {message}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="flex justify-end gap-2 text-base">
            <button type="button" onClick={cancel} className={plainButton}>
              {failed.length > 0 ? "Close" : "Cancel"}
            </button>
            <button type="submit" disabled={add.isPending || emails.length === 0} className={mainButton}>
              {add.isPending ? "Adding…" : "Add"}
            </button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
