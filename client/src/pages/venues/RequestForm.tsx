import { type BookingWindow, MAX_CHOICES, STEP_MINUTES, type Venue } from "@fest/shared";
import { type FormEvent, useState } from "react";
import { DeleteIcon } from "../../components/icons";
import { fromMoment, MomentFields, toMoment } from "../../components/MomentFields";
import { deleteButton, field, mainButton, plainButton } from "../../components/styles";
import { useAskFlexible } from "../../lib/allotment";
import { dayOf, formatDay, formatMinutes, formatTime, HOUR, startsBetween } from "../../lib/time";
import { type About, type AboutEvent, AboutFields } from "./AboutFields";

const STEP = STEP_MINUTES * 60_000;
const durations = Array.from({ length: 24 }, (_, i) => (i + 1) * STEP_MINUTES); // up to 12 hours
const ANY_TIME = "";

interface RequestFormProps {
  events: AboutEvent[];
  eventId?: string; // chosen already
  venues: Venue[];
  wanted: { venueId: string; startsAt: string } | null;
  startsAt: Date;
  times: BookingWindow;
  cancel: () => void;
  onSent: () => void;
}

export function RequestForm({ events, eventId, venues, wanted, startsAt, times, cancel, onSent }: RequestFormProps) {
  const [about, setAbout] = useState<About>({ eventId: eventId ?? events[0]?.id ?? "", headcount: "", requirements: "" });
  const opensAt = new Date(times.opensAt);
  const closesAt = new Date(times.closesAt);
  const [earliest, setEarliest] = useState(() => toMoment(new Date(Math.ceil(startsAt.getTime() / STEP) * STEP)));
  const [latest, setLatest] = useState(() =>
    toMoment(new Date(Math.floor(Math.min(startsAt.getTime() + 6 * HOUR, closesAt.getTime()) / STEP) * STEP)),
  );
  const [minMinutes, setMin] = useState(120);
  const [maxMinutes, setMax] = useState(180);
  const [choices, setChoices] = useState<{ key: number; venueId: string; startsAt: string }[]>(wanted ? [{ key: 1, ...wanted }] : []);
  const [anyRoom, setAnyRoom] = useState(true);
  const request = useAskFlexible();

  const limits = { min: dayOf(opensAt), max: dayOf(closesAt), step: STEP / 1000 };
  const cleared = !earliest.time || !latest.time; // an emptied time box is not a moment
  const starts = cleared ? [] : startsBetween(fromMoment(earliest), fromMoment(latest), minMinutes);
  // Changing the cutoffs can leave out a start that was chosen before. Then it becomes "any time".
  const startOf = (choice: { startsAt: string }) => (starts.includes(choice.startsAt) ? choice.startsAt : ANY_TIME);
  const changeChoice = (key: number, change: object) =>
    setChoices(choices.map((choice) => (choice.key === key ? { ...choice, ...change } : choice)));

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    request.mutate(
      {
        ...about,
        headcount: Number(about.headcount),
        minMinutes,
        maxMinutes,
        earliestStart: fromMoment(earliest),
        latestEnd: fromMoment(latest),
        choices: choices.map((choice) => ({ venueId: choice.venueId, startsAt: startOf(choice) || null })),
        anyRoom,
      },
      { onSuccess: onSent },
    );
  }

  // Every box has the height of the date boxes, so the rows of the two columns line up.
  return (
    <form
      onSubmit={handleSubmit}
      className="mt-4 text-sm [&_input:not([type=checkbox],[type=date])]:h-10 [&_select]:h-10"
    >
      <div className="grid gap-x-8 gap-y-4 md:grid-cols-2">
        <div className="min-w-0 space-y-4">
          <AboutFields isChosen={eventId !== undefined} events={events} value={about} onChange={setAbout} mostPeople={Math.max(...venues.map(({ capacity }) => capacity))} />
          <section className="rounded-lg bg-brand-tint p-3 text-brand-ink">
            <h3 className="font-semibold">Does only one room and time work for you?</h3>
            <p className="mt-1">For example, only the Main Auditorium from 6 pm to 8 pm:</p>
            <ul className="mt-1 list-disc space-y-0.5 pl-5">
              <li>
                <b className="font-semibold">At least</b> 2 h, <b className="font-semibold">At most</b> 2 h
              </li>
              <li>
                <b className="font-semibold">Earliest start</b> 6 pm, <b className="font-semibold">Latest end</b> 8 pm
              </li>
              <li>
                <b className="font-semibold">Preferences</b> only Main Auditorium, and untick "Any other room"
              </li>
            </ul>
          </section>
        </div>
        <div className="min-w-0 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <label className="block font-medium">
              At least
              <select
                value={minMinutes}
                onChange={(event) => {
                  const chosen = Number(event.target.value);
                  setMin(chosen);
                  setMax(Math.max(chosen, maxMinutes));
                }}
                className={`${field} font-normal`}
              >
                {durations.map((one) => (
                  <option key={one} value={one}>
                    {formatMinutes(one)}
                  </option>
                ))}
              </select>
            </label>
            <label className="block font-medium">
              At most
              <select value={maxMinutes} onChange={(event) => setMax(Number(event.target.value))} className={`${field} font-normal`}>
                {durations
                  .filter((one) => one >= minMinutes)
                  .map((one) => (
                    <option key={one} value={one}>
                      {formatMinutes(one)}
                    </option>
                  ))}
              </select>
            </label>
          </div>
          <MomentFields name="Earliest start" value={earliest} onChange={setEarliest} {...limits} />
          <MomentFields name="Latest end" value={latest} onChange={setLatest} {...limits} />

          <fieldset>
            <legend className="font-medium">
              Preferences <span className="font-normal text-ink-soft">(optional, best first)</span>
            </legend>
            <ol className="mt-1 space-y-2">
              {choices.map((choice, i) => (
                <li key={choice.key} className="flex items-center gap-2">
                  <span className="w-3 shrink-0 text-ink-soft">{i + 1}</span>
                  <select
                    aria-label={`Room of preference ${i + 1}`}
                    value={choice.venueId}
                    onChange={(event) => changeChoice(choice.key, { venueId: event.target.value })}
                    className={field.replace("mt-1 ", "")}
                  >
                    {venues.map(({ id, name, capacity }) => (
                      <option key={id} value={id}>
                        {name} ({capacity.toLocaleString("en-IN")} people)
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label={`Start of preference ${i + 1}`}
                    value={startOf(choice)}
                    onChange={(event) => changeChoice(choice.key, { startsAt: event.target.value })}
                    className={field.replace("mt-1 ", "")}
                  >
                    <option value={ANY_TIME}>Any time</option>
                    {starts.map((start) => (
                      <option key={start} value={start}>
                        {formatTime(start)}, {formatDay(start)}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    aria-label={`Remove preference ${i + 1}`}
                    onClick={() => setChoices(choices.filter(({ key }) => key !== choice.key))}
                    className={deleteButton}
                  >
                    <DeleteIcon />
                  </button>
                </li>
              ))}
            </ol>
            {choices.length < MAX_CHOICES && (
              <button
                type="button"
                onClick={() => setChoices([...choices, { key: Math.max(0, ...choices.map(({ key }) => key)) + 1, venueId: venues[0]?.id ?? "", startsAt: ANY_TIME }])}
                className="mt-2 font-medium text-brand-ink hover:underline"
              >
                Add a room you would like
              </button>
            )}
          </fieldset>
          <label className="flex cursor-pointer items-center gap-3">
            <input type="checkbox" checked={anyRoom} onChange={(event) => setAnyRoom(event.target.checked)} className="size-4 shrink-0 accent-tick" />
            Any {choices.length > 0 && "other "}room that is big enough is fine
          </label>
        </div>
      </div>
      {request.error && (
        <p role="alert" className="mt-4 text-danger-ink">
          {request.error.message}
        </p>
      )}
      <div className="mt-4 flex justify-end gap-2 text-base">
        <button type="button" onClick={cancel} className={plainButton}>
          Cancel
        </button>
        <button type="submit" disabled={request.isPending} className={mainButton}>
          {request.isPending ? "Sending…" : "Send request"}
        </button>
      </div>
    </form>
  );
}
