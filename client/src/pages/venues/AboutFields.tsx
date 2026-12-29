import { LIMITS } from "@fest/shared";
import { field } from "../../components/styles";
import { TextBox } from "../../components/TextBox";

export interface About {
  eventId: string;
  headcount: string;
  requirements: string;
}

export interface AboutEvent {
  id: string;
  name: string;
}

interface AboutFieldsProps {
  events: AboutEvent[]; // the person's own events that still need a room
  value: About;
  onChange: (about: About) => void;
  mostPeople?: number;
  isChosen: boolean; // the event is in the title already
}

// What the request is about. The rest of the form is about rooms and times.
export function AboutFields({ events, value, onChange, mostPeople, isChosen }: AboutFieldsProps) {
  const save = (name: keyof About) => (event: { target: { value: string } }) => onChange({ ...value, [name]: event.target.value });
  return (
    <>
      {!isChosen && (
        <label className="block font-medium">
          For which event?
          <select value={value.eventId} onChange={save("eventId")} className={`${field} font-normal`}>
            {events.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
      )}
      <label className="block font-medium">
        How many people?
        <input
          type="number"
          inputMode="numeric"
          required
          min={1}
          max={mostPeople}
          value={value.headcount}
          onChange={save("headcount")}
          className={`${field} font-normal`}
        />
      </label>
      <label className="block font-medium">
        Anything you need? <span className="font-normal text-ink-soft">(optional)</span>
        <TextBox
          lines={2}
          limit={LIMITS.requirements}
          placeholder="Projector, two microphones"
          value={value.requirements}
          onText={(requirements) => onChange({ ...value, requirements })}
          look={`${field} font-normal md:h-16`}
        />
      </label>
    </>
  );
}
