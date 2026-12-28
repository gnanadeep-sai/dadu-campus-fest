import type { EventPage, Guest, GuestKind } from "@fest/shared";
import { type FormEvent, useState } from "react";
import { Dialog } from "../../components/Dialog";
import { field, mainButton, plainButton } from "../../components/styles";
import { useAddGuest, useChangeGuest } from "../../lib/events";
import { formatDay, formatTime, HOUR, startsBetween } from "../../lib/time";

const kinds: { value: GuestKind; label: string }[] = [
  { value: "guest", label: "Guest" },
  { value: "performer", label: "Performer" },
];

interface GuestDialogProps {
  event: EventPage;
  guest: Guest | undefined; // empty when inviting someone new
  onInvited: (link: { name: string; code: string }) => void;
  onClose: () => void;
}

export function GuestDialog({ event, guest, onInvited, onClose }: GuestDialogProps) {
  const [kind, setKind] = useState<GuestKind>(guest?.kind ?? "guest");
  const [name, setName] = useState(guest?.name ?? "");
  const [email, setEmail] = useState(guest?.email ?? "");
  const [arrivesAt, setArrivesAt] = useState(guest?.arrivesAt ?? "");
  const [logistics, setLogistics] = useState(guest?.logistics ?? "");
  const add = useAddGuest(event.id);
  const change = useChangeGuest(event.id);
  const saving = guest ? change : add;

  // Every half hour from a day before the event until half an hour before its end.
  const { startsAt, endsAt } = event;
  const arrivals = startsAt && endsAt ? startsBetween(new Date(Date.parse(startsAt) - 24 * HOUR).toISOString(), endsAt, 30) : [];
  if (guest?.arrivesAt && !arrivals.includes(guest.arrivesAt)) arrivals.unshift(guest.arrivesAt);

  function submit(submitted: FormEvent, close: () => void) {
    submitted.preventDefault();
    const details = { kind, name, email, arrivesAt: arrivesAt || null, logistics };
    if (guest) change.mutate({ id: guest.id, guest: details }, { onSuccess: close });
    else {
      add.mutate(details, {
        onSuccess: ({ code }) => {
          close();
          onInvited({ name, code });
        },
      });
    }
  }

  return (
    <Dialog title={guest ? `Change ${guest.name}` : "Invite someone"} onClose={onClose}>
      {(close, cancel) => (
        <form onSubmit={(submitted) => submit(submitted, close)} className="mt-4 space-y-4 text-sm">
          <div role="radiogroup" aria-label="Who are they?" className="grid grid-cols-2 gap-2">
            {kinds.map(({ value, label }) => (
              <label
                key={value}
                className={`cursor-pointer rounded-md border py-2 text-center font-semibold has-focus-visible:outline-2 has-focus-visible:outline-brand-ink ${
                  kind === value ? "border-brand-ink bg-brand-tint text-brand-ink" : "border-line-strong hover:bg-subtle"
                }`}
              >
                <input type="radio" name="kind" checked={kind === value} onChange={() => setKind(value)} className="sr-only" />
                {label}
              </label>
            ))}
          </div>
          <label className="block font-medium">
            Name
            <input required minLength={2} maxLength={100} value={name} onChange={(changed) => setName(changed.target.value)} className={`${field} font-normal`} />
          </label>
          <label className="block font-medium">
            Email
            <input required type="email" maxLength={200} value={email} onChange={(changed) => setEmail(changed.target.value)} className={`${field} font-normal`} />
          </label>
          <label className="block font-medium">
            Arrives at <span className="font-normal text-ink-soft">(optional)</span>
            <select value={arrivesAt} onChange={(changed) => setArrivesAt(changed.target.value)} className={`${field} font-normal`}>
              <option value="">{startsAt ? "Not decided" : "Can be set once the event has a time"}</option>
              {arrivals.map((time) => (
                <option key={time} value={time}>
                  {formatDay(time)}, {formatTime(time)}
                </option>
              ))}
            </select>
          </label>
          <label className="block font-medium">
            Arrangements <span className="font-normal text-ink-soft">(optional, they see this too)</span>
            <textarea
              rows={3}
              maxLength={500}
              placeholder="Pick-up at Gate 1, two microphones, vegetarian dinner"
              value={logistics}
              onChange={(changed) => setLogistics(changed.target.value)}
              className={`${field} font-normal`}
            />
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
              {saving.isPending ? "Saving…" : guest ? "Save" : "Get the link"}
            </button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
