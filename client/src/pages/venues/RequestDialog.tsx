import { type BookingWindow, istTime, type Venue } from "@fest/shared";
import { type FormEvent, useState } from "react";
import { DateBox } from "../../components/DateBox";
import { Dialog } from "../../components/Dialog";
import { field, mainButton, plainButton } from "../../components/styles";
import { useRequestBooking } from "../../lib/bookings";
import { addDays, dayOf, formatRange, HOUR, timeOf } from "../../lib/time";

interface RequestDialogProps {
  venues: Venue[];
  venueId: string;
  startsAt: Date; // a suggestion, which can be changed in the form
  times: BookingWindow;
  onClose: () => void;
  onSent: () => void;
}

export function RequestDialog({ venues, venueId, startsAt, times, onClose, onSent }: RequestDialogProps) {
  const closesAt = new Date(times.closesAt);
  const suggestedEnd = new Date(Math.min(startsAt.getTime() + 2 * HOUR, closesAt.getTime()));
  const [form, setForm] = useState({
    venueId,
    date: dayOf(startsAt),
    from: timeOf(startsAt),
    to: timeOf(suggestedEnd),
    headcount: "",
    purpose: "",
    requirements: "",
  });
  const request = useRequestBooking();
  const capacity = venues.find(({ id }) => id === form.venueId)?.capacity;
  const endsNextDay = form.to < form.from; // such as 10 pm to 2 am

  // One function for every field: it returns the handler that saves that field.
  const save = (name: keyof typeof form) => (event: { target: { value: string } }) =>
    setForm({ ...form, [name]: event.target.value });

  function handleSubmit(event: FormEvent, close: () => void) {
    event.preventDefault();
    request.mutate(
      {
        venueId: form.venueId,
        purpose: form.purpose,
        headcount: Number(form.headcount),
        requirements: form.requirements,
        startsAt: istTime(form.date, form.from).toISOString(),
        endsAt: istTime(endsNextDay ? addDays(form.date, 1) : form.date, form.to).toISOString(),
      },
      {
        onSuccess: () => {
          onSent();
          close();
        },
      },
    );
  }

  return (
    <Dialog title="Request a room" onClose={onClose}>
      {(close) => (
        <form onSubmit={(event) => handleSubmit(event, close)} className="mt-4 space-y-4 text-sm">
          <label className="block font-medium">
            Venue
            <select value={form.venueId} onChange={save("venueId")} className={`${field} font-normal`}>
              {venues.map((venue) => (
                <option key={venue.id} value={venue.id}>
                  {venue.name} ({venue.capacity.toLocaleString("en-IN")} pax)
                </option>
              ))}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <label className="col-span-2 block font-medium sm:col-span-1">
              Date
              <DateBox min={dayOf(new Date(times.opensAt))} max={dayOf(closesAt)} value={form.date} onChange={(date) => setForm({ ...form, date })} className="mt-1" />
            </label>
            <label className="block font-medium">
              From
              <input type="time" required value={form.from} onChange={save("from")} className={`${field} font-normal`} />
            </label>
            <label className="block font-medium">
              To
              <input type="time" required value={form.to} onChange={save("to")} className={`${field} font-normal`} />
            </label>
          </div>
          <p className="text-ink-soft">
            {endsNextDay && "This ends on the next day. "}
            Open {formatRange(times.opensAt, times.closesAt)}
          </p>
          <label className="block font-medium">
            What is it for?
            <input
              required
              minLength={3}
              maxLength={100}
              placeholder="Dance practice"
              value={form.purpose}
              onChange={save("purpose")}
              className={`${field} font-normal`}
            />
          </label>
          <label className="block font-medium">
            How many people?
            <input
              type="number"
              inputMode="numeric"
              required
              min={1}
              max={capacity}
              value={form.headcount}
              onChange={save("headcount")}
              className={`${field} font-normal`}
            />
          </label>
          <label className="block font-medium">
            Anything you need? <span className="font-normal text-ink-soft">(optional)</span>
            <textarea
              rows={2}
              maxLength={500}
              placeholder="Projector, two microphones"
              value={form.requirements}
              onChange={save("requirements")}
              className={`${field} font-normal`}
            />
          </label>
          {request.isError && (
            <p role="alert" className="text-danger-ink">
              {request.error.message}
            </p>
          )}
          <div className="flex justify-end gap-2 text-base">
            <button type="button" onClick={close} className={plainButton}>
              Cancel
            </button>
            <button type="submit" disabled={request.isPending} className={mainButton}>
              {request.isPending ? "Sending…" : "Send request"}
            </button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
