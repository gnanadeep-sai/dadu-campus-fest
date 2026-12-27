import { field } from "../../components/styles";

export interface About {
  purpose: string;
  headcount: string;
  requirements: string;
}

interface AboutFieldsProps {
  value: About;
  onChange: (about: About) => void;
  mostPeople?: number;
}

// What the request is about. The rest of the form is about rooms and times.
export function AboutFields({ value, onChange, mostPeople }: AboutFieldsProps) {
  const save = (name: keyof About) => (event: { target: { value: string } }) => onChange({ ...value, [name]: event.target.value });
  return (
    <>
      <label className="block font-medium">
        What is it for?
        <input
          required
          minLength={3}
          maxLength={100}
          placeholder="Dance practice"
          value={value.purpose}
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
          max={mostPeople}
          value={value.headcount}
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
          value={value.requirements}
          onChange={save("requirements")}
          className={`${field} font-normal md:h-16`}
        />
      </label>
    </>
  );
}
