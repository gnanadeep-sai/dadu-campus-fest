import { type EntryTimes, istTime, type Member } from "@fest/shared";
import { useState } from "react";
import { Dialog } from "../../components/Dialog";
import { field, mainButton, plainButton } from "../../components/styles";
import { useSetEntryTimes } from "../../lib/roles";
import { dayOf, timeOf } from "../../lib/time";

// The form of the browser's date and time box, such as 2026-12-30T09:00, in Indian time.
const toBox = (iso: string | null) => (iso ? `${dayOf(new Date(iso))}T${timeOf(new Date(iso))}` : "");
function fromBox(text: string) {
  const [day = "", time] = text.split("T");
  return text ? istTime(day, time).toISOString() : null;
}

// When an attendee may enter by the main gate.
export function EntryTimesDialog({ member, times, onClose }: { member: Member; times: EntryTimes; onClose: () => void }) {
  const [earliest, setEarliest] = useState(toBox(times.earliest));
  const [latest, setLatest] = useState(toBox(times.latest));
  const save = useSetEntryTimes(member.id);
  return (
    <Dialog title="Check-in times" onClose={onClose}>
      {(close, cancel) => (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            save.mutate({ earliest: fromBox(earliest), latest: fromBox(latest) }, { onSuccess: close });
          }}
          className="mt-1 text-sm"
        >
          <p className="wrap-anywhere text-ink-soft">{member.displayName ?? member.email} can enter by the main gate only between these. Leave one empty for no limit.</p>
          <label className="mt-3 block font-medium">
            Earliest check-in
            <input type="datetime-local" max="2100-01-01T00:00" value={earliest} onChange={(event) => setEarliest(event.target.value)} className={field} />
          </label>
          <label className="mt-3 block font-medium">
            Latest check-in
            <input type="datetime-local" max="2100-01-01T00:00" value={latest} onChange={(event) => setLatest(event.target.value)} className={field} />
          </label>
          {save.isError && (
            <p role="alert" className="mt-2 text-danger-ink">
              {save.error.message}
            </p>
          )}
          <div className="mt-4 flex justify-end gap-2 text-base">
            <button type="button" onClick={cancel} className={plainButton}>
              Cancel
            </button>
            <button type="submit" disabled={save.isPending} className={mainButton}>
              {save.isPending ? "Saving…" : "Save"}
            </button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
