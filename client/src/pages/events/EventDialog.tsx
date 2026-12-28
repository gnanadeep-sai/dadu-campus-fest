import { type CurrentUser, formatRupees, MAX_EVENT_PHONES, MAX_PEOPLE_PER_PASS, MAX_PRICE_PAISE, type OwnEvent, type Visibility } from "@fest/shared";
import { type FormEvent, useState } from "react";
import { Link, useNavigate } from "react-router";
import { Dialog } from "../../components/Dialog";
import { PhoneFields } from "../../components/PhoneFields";
import { field, mainButton, plainButton } from "../../components/styles";
import { useAddEvent, useChangeEvent } from "../../lib/events";

const kinds: { value: Visibility; label: string; text: string }[] = [
  { value: "public", label: "Public", text: "Everyone sees it and can get a pass." },
  { value: "private", label: "Private", text: "Only people you add see it and get in." },
];

// Adds an event, or changes one that exists. The room comes later.
export function EventDialog({ user, event, onClose }: { user: CurrentUser; event?: OwnEvent; onClose: () => void }) {
  const [name, setName] = useState(event?.name ?? "");
  const [description, setDescription] = useState(event?.description ?? "");
  const [visibility, setVisibility] = useState<Visibility>(event?.visibility ?? "public");
  const [price, setPrice] = useState(event?.pricePaise ? String(event.pricePaise / 100) : "");
  const [peoplePerPass, setPeoplePerPass] = useState(event?.peoplePerPass ?? 1);
  const [extraPhones, setExtraPhones] = useState(event?.extraPhones ?? []);
  const add = useAddEvent();
  const change = useChangeEvent(event?.id ?? "");
  const saving = event ? change : add;
  const navigate = useNavigate();

  function submit(submitted: FormEvent, close: () => void) {
    submitted.preventDefault();
    const pricePaise = visibility === "public" ? Math.round(Number(price) * 100) : 0;
    const details = { name, description, visibility, pricePaise, peoplePerPass, extraPhones };
    if (event) change.mutate(details, { onSuccess: close });
    else {
      add.mutate(details, {
        onSuccess: ({ id }) => {
          close();
          navigate(`/event/${id}`);
        },
      });
    }
  }

  return (
    <Dialog title={event ? "Change the event" : "Add an event"} onClose={onClose}>
      {(close, cancel) => (
        <form onSubmit={(submitted) => submit(submitted, close)} className="mt-4 space-y-4 text-sm">
          <label className="block font-medium">
            Name
            <input required minLength={3} maxLength={100} value={name} onChange={(changed) => setName(changed.target.value)} className={`${field} font-normal`} />
          </label>
          <label className="block font-medium">
            Description <span className="font-normal text-ink-soft">(optional, shown when someone opens the event)</span>
            <textarea rows={5} maxLength={1000} placeholder="What happens, who it is for, and what to bring" value={description} onChange={(changed) => setDescription(changed.target.value)} className={`${field} font-normal`} />
          </label>
          <div role="radiogroup" aria-label="Who can come?" className="grid grid-cols-2 gap-2">
            {kinds.map(({ value, label, text }) => (
              <label
                key={value}
                className={`cursor-pointer rounded-md border p-3 has-focus-visible:outline-2 has-focus-visible:outline-brand-ink ${
                  visibility === value ? "border-brand-ink bg-brand-tint text-brand-ink" : "border-line-strong hover:bg-subtle"
                }`}
              >
                <input type="radio" name="visibility" checked={visibility === value} onChange={() => setVisibility(value)} className="sr-only" />
                <span className="block font-semibold">{label}</span>
                {text}
              </label>
            ))}
          </div>
          {visibility === "public" && (
            <label className="block font-medium">
              Price of a pass in ₹ <span className="font-normal text-ink-soft">(leave empty for a free event)</span>
              <input
                type="number"
                inputMode="decimal"
                min={0}
                max={MAX_PRICE_PAISE / 100}
                step="0.01"
                placeholder="Free"
                value={price}
                onChange={(changed) => setPrice(changed.target.value)}
                className={`${field} font-normal`}
              />
              {event && event.takenPaise > 0 && (
                <span className="mt-1 block font-normal text-ink-soft">People who already paid keep their pass. They paid {formatRupees(event.takenPaise)} altogether.</span>
              )}
            </label>
          )}
          <label className="block font-medium">
            People per pass
            <select value={peoplePerPass} onChange={(changed) => setPeoplePerPass(Number(changed.target.value))} className={`${field} font-normal`}>
              {Array.from({ length: MAX_PEOPLE_PER_PASS }, (_, i) => i + 1).map((people) => (
                <option key={people} value={people}>
                  {people === 1 ? "1 person" : `${people} people`}
                </option>
              ))}
            </select>
            {peoplePerPass > 1 && <span className="mt-1 block font-normal text-ink-soft">They have to come in together, because a pass can be scanned once.</span>}
            {event && event.passes > 0 && peoplePerPass !== event.peoplePerPass && (
              <span className="mt-1 block font-normal text-ink-soft">Passes people already have stay as they are.</span>
            )}
          </label>
          <div>
            <p className="font-medium">Contact</p>
            <p className="mt-0.5 mb-2 text-ink-soft">
              {user.phones.length > 0 ? `${user.phones.join(", ")} from your profile. ` : "You have no contact number yet. "}
              <Link to="/profile" className="font-medium text-brand-ink hover:underline">
                {user.phones.length > 0 ? "Change" : "Add one for all your events"}
              </Link>
            </p>
            <PhoneFields label="Extra number" hint="(only for this event)" most={MAX_EVENT_PHONES} phones={extraPhones} onChange={setExtraPhones} />
          </div>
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
              {saving.isPending ? "Saving…" : event ? "Save" : "Add event"}
            </button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
