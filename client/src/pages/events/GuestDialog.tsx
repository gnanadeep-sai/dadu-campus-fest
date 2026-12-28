import { type Guest, LIMITS } from "@fest/shared";
import { type FormEvent, useState } from "react";
import { Dialog } from "../../components/Dialog";
import { mainButton, plainButton } from "../../components/styles";
import { TextBox } from "../../components/TextBox";
import { useAddGuest, useChangeGuest } from "../../lib/guests";

// Asks an admin for a guest, or changes a request that is not approved yet.
export function GuestDialog({ eventId, guest, onClose }: { eventId: string; guest: Guest | undefined; onClose: () => void }) {
  const [name, setName] = useState(guest?.name ?? "");
  const [reason, setReason] = useState(guest?.reason ?? "");
  const [workLink, setWorkLink] = useState(guest?.workLink ?? "");
  const [requirements, setRequirements] = useState(guest?.requirements ?? "");
  const [email, setEmail] = useState(guest?.email ?? "");
  const add = useAddGuest(eventId);
  const change = useChangeGuest(eventId);
  const saving = guest ? change : add;

  function submit(submitted: FormEvent, close: () => void) {
    submitted.preventDefault();
    const details = { name, reason, workLink, requirements, email };
    if (guest) change.mutate({ id: guest.id, guest: details }, { onSuccess: close });
    else add.mutate(details, { onSuccess: close });
  }

  return (
    <Dialog title={guest ? `Change the request for ${guest.name}` : "Ask for a guest"} onClose={onClose}>
      {(close, cancel) => (
        <form onSubmit={(submitted) => submit(submitted, close)} className="mt-1 space-y-4 text-sm">
          <p className="text-ink-soft">An admin decides. If they say yes, the guest gets a QR for the main gate by email.</p>
          <label className="block font-medium">
            Name of the guest
            <TextBox required minLength={2} limit={LIMITS.guestName} value={name} onText={setName} />
          </label>
          <label className="block font-medium">
            Why are they coming?
            <TextBox
              required
              minLength={3}
              lines={3}
              limit={LIMITS.guestReason}
              placeholder="What they will do at your event, and why you chose them"
              value={reason}
              onText={setReason}
            />
          </label>
          <label className="block font-medium">
            Where can we see their work? <span className="font-normal text-ink-soft">(optional)</span>
            <TextBox inputMode="url" limit={LIMITS.workLink} placeholder="Link to their portfolio, website, YouTube or Instagram" value={workLink} onText={setWorkLink} />
          </label>
          <label className="block font-medium">
            What do they need? <span className="font-normal text-ink-soft">(optional)</span>
            <TextBox
              lines={3}
              limit={LIMITS.guestRequirements}
              placeholder="Two microphones, a projector, pick-up at the station, vegetarian dinner"
              value={requirements}
              onText={setRequirements}
            />
          </label>
          <label className="block font-medium">
            Their email <span className="font-normal text-ink-soft">(the QR is sent here)</span>
            <TextBox required type="email" limit={LIMITS.email} value={email} onText={setEmail} />
          </label>
          {saving.isError && (
            <p role="alert" className="text-danger-ink">
              {saving.error.message}
            </p>
          )}
          <div className="flex justify-end gap-2 text-base">
            <button type="button" onClick={cancel} className={plainButton}>
              Cancel
            </button>
            <button type="submit" disabled={saving.isPending} className={mainButton}>
              {saving.isPending ? "Sending…" : guest ? "Send again" : "Send request"}
            </button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
