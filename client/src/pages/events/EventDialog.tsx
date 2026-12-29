import { type CurrentUser, formatRupees, LIMITS, MAX_CLUB_PHONES, MAX_EVENT_PHONES, MAX_PASS_LIMIT, MAX_PEOPLE_PER_PASS, MAX_PRICE_PAISE, type OwnEvent, type Visibility } from "@fest/shared";
import { type FormEvent, type ReactNode, useState } from "react";
import { useNavigate } from "react-router";
import { Dialog } from "../../components/Dialog";
import { PhoneFields } from "../../components/PhoneFields";
import { field, mainButton, plainButton } from "../../components/styles";
import { TextBox } from "../../components/TextBox";
import { useUpdateProfile } from "../../lib/auth";
import { useAddEvent, useChangeEvent } from "../../lib/events";

const kinds: { value: Visibility; label: string; text: string }[] = [
  { value: "public", label: "Public", text: "Everyone sees it and can get a pass." },
  { value: "private", label: "Private", text: "Only people you add see it and get in." },
];

interface EventDialogProps {
  user: CurrentUser;
  event?: OwnEvent;
  onAdded?: (event: { id: string; name: string }) => void; // instead of going to the page of the new event
  onClose: () => void;
}

// Adds an event, or changes one that exists. The room comes later.
export function EventDialog({ user, event, onAdded, onClose }: EventDialogProps) {
  const [name, setName] = useState(event?.name ?? "");
  const [description, setDescription] = useState(event?.description ?? "");
  const [visibility, setVisibility] = useState<Visibility>(event?.visibility ?? "public");
  const [price, setPrice] = useState(event?.pricePaise ? String(event.pricePaise / 100) : "");
  const [peoplePerPass, setPeoplePerPass] = useState(event?.peoplePerPass ?? 1);
  const [limit, setLimit] = useState(String(event?.passLimit ?? ""));
  const [limitEach, setLimitEach] = useState(String(event?.passesPerPerson ?? ""));
  const [extraPhones, setExtraPhones] = useState(event?.extraPhones ?? []);
  const [phones, setPhones] = useState(user.phones);
  const profile = useUpdateProfile();
  const add = useAddEvent();
  const change = useChangeEvent(event?.id ?? "");
  const saving = event ? change : add;
  const isSaving = profile.isPending || saving.isPending;
  const problem = profile.error ?? saving.error;
  const navigate = useNavigate();

  // The numbers of the club are part of its profile, so they are saved first.
  function submit(submitted: FormEvent, close: () => void) {
    submitted.preventDefault();
    const typed = phones.map((phone) => phone.trim()).filter(Boolean);
    if (typed.join() === user.phones.join()) save(close);
    else profile.mutate({ phones: typed }, { onSuccess: () => save(close) });
  }

  function save(close: () => void) {
    const pricePaise = visibility === "public" ? Math.round(Number(price) * 100) : 0;
    const passLimit = visibility === "public" && limit !== "" ? Number(limit) : null;
    const passesPerPerson = visibility === "public" && limitEach !== "" ? Number(limitEach) : null;
    const details = { name, description, visibility, pricePaise, peoplePerPass, passLimit, passesPerPerson, extraPhones };
    if (event) change.mutate(details, { onSuccess: close });
    else {
      add.mutate(details, {
        onSuccess: ({ id }) => {
          close();
          if (onAdded) onAdded({ id, name });
          else navigate(`/event/${id}`);
        },
      });
    }
  }

  return (
    <Dialog title={event ? "Change the event" : "Add an event"} wide onClose={onClose}>
      {(close, cancel) => (
        <form onSubmit={(submitted) => submit(submitted, close)} className="mt-4 space-y-4 text-sm">
          <div className="grid gap-x-8 gap-y-6 md:grid-cols-2">
            <div className="min-w-0 space-y-6">
              <Part title="About">
                <label className="block font-medium">
                  Name
                  <TextBox required minLength={3} limit={LIMITS.eventName} value={name} onText={setName} />
                </label>
                <label className="block font-medium">
                  Description <span className="font-normal text-ink-soft">(optional, shown when someone opens the event)</span>
                  <TextBox lines={5} limit={LIMITS.eventDescription} placeholder="What happens, who it is for, and what to bring" value={description} onText={setDescription} />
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
              </Part>
            </div>
            <div className="min-w-0 space-y-6">
              <Part title="Passes">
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
                        {people === 1 ? "1 person" : `Up to ${people} people`}
                      </option>
                    ))}
                  </select>
                  {peoplePerPass > 1 && <span className="mt-1 block font-normal text-ink-soft">They have to come in together, because a pass can be scanned once.</span>}
                  {event && event.passes > 0 && peoplePerPass !== event.peoplePerPass && (
                    <span className="mt-1 block font-normal text-ink-soft">Passes people already have stay as they are.</span>
                  )}
                </label>
                {visibility === "public" && (
                  <label className="block font-medium">
                    Number of passes <span className="font-normal text-ink-soft">(leave empty for no limit)</span>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={MAX_PASS_LIMIT}
                      step={1}
                      placeholder="No limit"
                      value={limit}
                      onChange={(changed) => setLimit(changed.target.value)}
                      className={`${field} font-normal`}
                    />
                    {limit !== "" && event && Number(limit) < event.passes && (
                      <span className="mt-1 block font-normal text-ink-soft">{event.passes} are already out. Those stay, but nobody can get a new one.</span>
                    )}
                  </label>
                )}
                {visibility === "public" && (
                  <label className="block font-medium">
                    Passes per person <span className="font-normal text-ink-soft">(leave empty for no limit)</span>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={MAX_PASS_LIMIT}
                      step={1}
                      placeholder="No limit"
                      value={limitEach}
                      onChange={(changed) => setLimitEach(changed.target.value)}
                      className={`${field} font-normal`}
                    />
                    {limitEach !== "" && event && event.passes > 0 && limitEach !== String(event.passesPerPerson ?? "") && (
                      <span className="mt-1 block font-normal text-ink-soft">People who already have more keep them.</span>
                    )}
                  </label>
                )}
              </Part>
              <Part title="Contact">
                <PhoneFields label="Your numbers" hint="(shown on all your events)" most={MAX_CLUB_PHONES} phones={phones} onChange={setPhones} />
                <PhoneFields label="Extra number" hint="(only for this event)" most={MAX_EVENT_PHONES} phones={extraPhones} onChange={setExtraPhones} />
              </Part>
            </div>
          </div>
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
              {isSaving ? "Saving…" : event ? "Save" : "Add event"}
            </button>
          </div>
        </form>
      )}
    </Dialog>
  );
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="mb-3 border-b border-line pb-1 text-base font-semibold">{title}</h3>
      <div className="space-y-4">{children}</div>
    </section>
  );
}
