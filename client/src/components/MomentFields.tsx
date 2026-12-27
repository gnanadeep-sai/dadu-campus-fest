import { istTime } from "@fest/shared";
import { dayOf, timeOf } from "../lib/time";
import { DateBox } from "./DateBox";
import { field } from "./styles";

// A date and a time next to each other, the way the form keeps them.
export interface Moment {
  date: string;
  time: string;
}
export const toMoment = (date: Date): Moment => ({ date: dayOf(date), time: timeOf(date) });
export const fromMoment = ({ date, time }: Moment) => istTime(date, time).toISOString();

interface MomentFieldsProps {
  name: string;
  value: Moment;
  onChange: (moment: Moment) => void;
  min?: string;
  max?: string;
  step?: number; // seconds between the times that can be chosen
}

export function MomentFields({ name, value, onChange, min, max, step }: MomentFieldsProps) {
  return (
    <fieldset>
      <legend className="font-medium">{name}</legend>
      <div className="mt-1 grid grid-cols-2 gap-3">
        <DateBox label={`${name} date`} value={value.date} min={min} max={max} onChange={(date) => onChange({ ...value, date })} />
        <input
          type="time"
          aria-label={`${name} time`}
          required
          step={step}
          value={value.time}
          onChange={(event) => onChange({ ...value, time: event.target.value })}
          className={field.replace("mt-1 ", "")}
        />
      </div>
    </fieldset>
  );
}
