import { useState } from "react";
import { Link } from "react-router";
import { Dialog } from "../../components/Dialog";
import { mainButton, plainButton } from "../../components/styles";
import { useBookingSettings, useSaveBookingSettings } from "../../lib/bookings";

const kinds = [
  { flexible: true, title: "Flexible", about: "Clubs say which times and rooms work for them, and rooms are given out to all of them together." },
  { flexible: false, title: "Normal", about: "Clubs ask for one exact room and time, and each request is approved or rejected." },
];

// For admins: whether clubs can ask for rooms at all, and how.
export function BookingSettingsDialog({ onClose }: { onClose: () => void }) {
  const settings = useBookingSettings();
  const save = useSaveBookingSettings();
  const [changes, setChanges] = useState<{ accepting?: boolean; flexible?: boolean }>({});
  const now = settings.data && { ...settings.data, ...changes };
  const locked = (settings.data?.waiting ?? 0) > 0;

  return (
    <Dialog title="Booking settings" onClose={onClose}>
      {(close, cancel) =>
        now ? (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              save.mutate(changes, { onSuccess: close });
            }}
            className="mt-3 space-y-5 text-sm"
          >
            <label className="flex cursor-pointer items-start gap-3">
              <input
                type="checkbox"
                checked={now.accepting}
                onChange={(event) => setChanges({ ...changes, accepting: event.target.checked })}
                className="mt-0.5 size-4 shrink-0 accent-tick"
              />
              <span>
                <span className="block font-medium">Accept new room requests</span>
                <span className="block text-ink-soft">When this is off, clubs cannot ask for rooms. Waiting requests can still be decided.</span>
              </span>
            </label>

            <fieldset disabled={locked}>
              <legend className="font-medium">How do clubs ask for rooms?</legend>
              <div className="mt-2 space-y-2">
                {kinds.map(({ flexible, title, about }) => (
                  <label
                    key={title}
                    className={`flex items-start gap-3 rounded-lg border p-3 ${
                      now.flexible === flexible ? "border-brand-ink bg-brand-tint" : "border-line-strong"
                    } ${locked ? "opacity-60" : "cursor-pointer"}`}
                  >
                    <input
                      type="radio"
                      name="kind"
                      checked={now.flexible === flexible}
                      onChange={() => setChanges({ ...changes, flexible })}
                      className="mt-0.5 size-4 shrink-0 accent-tick"
                    />
                    <span>
                      <span className="block font-medium">{title}</span>
                      <span className="block text-ink-soft">{about}</span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
            {locked && (
              <p>
                {now.waiting === 1 ? "1 request is" : `${now.waiting} requests are`} still waiting. To switch, first decide on every request on the{" "}
                <Link to="/bookings" className="font-medium text-brand-ink underline">
                  Bookings page
                </Link>
                .{now.accepting && " Turning off new requests first helps."}
              </p>
            )}

            {save.isError && (
              <p role="alert" className="text-danger-ink">
                {save.error.message}
              </p>
            )}
            <div className="flex justify-end gap-2 text-base">
              <button type="button" onClick={cancel} className={plainButton}>
                Cancel
              </button>
              <button type="submit" disabled={save.isPending} className={mainButton}>
                {save.isPending ? "Saving…" : "Save"}
              </button>
            </div>
          </form>
        ) : (
          <p role={settings.isError ? "alert" : "status"} className="mt-3 text-sm">
            {settings.isError ? settings.error.message : "Loading…"}
          </p>
        )
      }
    </Dialog>
  );
}
