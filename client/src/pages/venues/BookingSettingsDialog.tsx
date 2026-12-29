import type { BookingWindow } from "@fest/shared";
import { type FormEvent, useState } from "react";
import { Link } from "react-router";
import { Dialog } from "../../components/Dialog";
import { fromMoment, MomentFields, toMoment } from "../../components/MomentFields";
import { mainButton, plainButton } from "../../components/styles";
import { useBookingSettings, useSaveBookingSettings, useSaveWindow } from "../../lib/bookings";

const kinds = [
  { flexible: true, title: "Flexible", about: "Clubs say which times and rooms work for them, and rooms are given out to all of them together." },
  { flexible: false, title: "Normal", about: "Clubs ask for one exact room and time, and each request is approved or rejected." },
];

// For admins: when rooms can be booked, whether clubs can ask for them at all, and how.
export function BookingSettingsDialog({ times, onClose }: { times: BookingWindow; onClose: () => void }) {
  const settings = useBookingSettings();
  const save = useSaveBookingSettings();
  const [changes, setChanges] = useState<{ accepting?: boolean; flexible?: boolean }>({});
  const now = settings.data && { ...settings.data, ...changes };
  const [opens, setOpens] = useState(() => toMoment(new Date(times.opensAt)));
  const [closes, setCloses] = useState(() => toMoment(new Date(times.closesAt)));
  const saveHours = useSaveWindow();
  const [outside, setOutside] = useState(0); // bookings that the new hours leave out
  const isSaving = save.isPending || saveHours.isPending;
  const problem = saveHours.error ?? save.error;
  const locked = (settings.data?.waiting ?? 0) > 0;

  async function submit(event: FormEvent, close: () => void) {
    event.preventDefault();
    const hours = { opensAt: fromMoment(opens), closesAt: fromMoment(closes) };
    const sameHours = Date.parse(hours.opensAt) === Date.parse(times.opensAt) && Date.parse(hours.closesAt) === Date.parse(times.closesAt);
    try {
      const left = sameHours ? 0 : (await saveHours.mutateAsync(hours)).bookingsOutside;
      if (Object.keys(changes).length > 0) await save.mutateAsync(changes);
      if (left > 0) setOutside(left);
      else close();
    } catch {
      // The message is shown in the form.
    }
  }

  return (
    <Dialog title="Booking settings" nothingToLose={outside > 0} onClose={onClose}>
      {(close, cancel) =>
        outside > 0 ? (
          <div className="mt-3 text-sm">
            <p role="status">
              Saved. {outside} existing {outside === 1 ? "booking is" : "bookings are"} partly or fully outside the new hours. They were kept, so check them under Decided.
            </p>
            <div className="mt-4 flex justify-end">
              <button type="button" onClick={close} className={mainButton}>
                Done
              </button>
            </div>
          </div>
        ) : now ? (
          <form
            onSubmit={(event) => submit(event, close)}
            className="mt-3 space-y-5 text-sm"
          >
            <section>
              <h3 className="font-medium">Booking hours of the fest</h3>
              <p className="mb-2 text-ink-soft">Rooms can only be requested between these times.</p>
              <div className="space-y-3">
                <MomentFields name="Start" value={opens} onChange={setOpens} />
                <MomentFields name="End" value={closes} onChange={setCloses} />
              </div>
            </section>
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
                {now.waiting === 1 ? "1 request is" : `${now.waiting} requests are`} still waiting. To switch, first decide on every request under{" "}
                <Link to="/bookings/requests" className="font-medium text-brand-ink underline">
                  Requests
                </Link>
                .{now.accepting && " Turning off new requests first helps."}
              </p>
            )}

            {problem && (
              <p role="alert" className="text-danger-ink">
                {problem.message}
              </p>
            )}
            <div className="flex justify-end gap-2 text-base">
              <button type="button" onClick={cancel} className={plainButton}>
                Cancel
              </button>
              <button type="submit" disabled={isSaving} className={mainButton}>
                {isSaving ? "Saving…" : "Save"}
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
