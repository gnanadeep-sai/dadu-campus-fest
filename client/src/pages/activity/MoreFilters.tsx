import { type ActivityFilter, istTime, type Named } from "@fest/shared";
import { type ReactNode, useEffect, useState } from "react";
import { field } from "../../components/styles";
import { type FilterChanges, useSettled } from "../../lib/activity";
import { useRoles } from "../../lib/roles";
import { dayOf, timeOf } from "../../lib/time";
import { FindBox } from "./FindBox";

interface MoreFiltersProps {
  filter: ActivityFilter;
  names: { person: Named | undefined; event: Named | undefined; venue: Named | undefined };
  onChange: (changes: FilterChanges) => void;
}

export function MoreFilters({ filter, names, onChange }: MoreFiltersProps) {
  const roles = useRoles().data ?? [];
  return (
    <div className="grid shrink-0 gap-x-4 gap-y-3 border-b border-line p-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
      <FindBox label="Person" kind="person" chosen={names.person} onChange={(person) => onChange({ person, part: person && filter.part })} />
      <Choice label="Their part" value={filter.part} disabled={!filter.person} onChange={(part) => onChange({ part })}>
        <option value="any">Either</option>
        <option value="actor">They did it</option>
        <option value="person">It happened to them</option>
      </Choice>
      <FindBox label="Event" kind="event" chosen={names.event} onChange={(event) => onChange({ event })} />
      <FindBox label="Venue" kind="venue" chosen={names.venue} onChange={(venue) => onChange({ venue })} />
      <MomentBox label="From" value={filter.from} onChange={(from) => onChange({ from })} />
      <MomentBox label="Until" value={filter.until} onChange={(until) => onChange({ until })} />
      <AmountBox label="Least amount in ₹" value={filter.least} onChange={(least) => onChange({ least })} />
      <AmountBox label="Most amount in ₹" value={filter.most} onChange={(most) => onChange({ most })} />
      <Choice label="Role of who did it" value={filter.role ?? ""} onChange={(role) => onChange({ role })}>
        <option value="">Any role</option>
        {roles.map(({ id, name }) => (
          <option key={id} value={name}>
            {name}
          </option>
        ))}
      </Choice>
      <Choice label="Result" value={filter.outcome ?? ""} onChange={(outcome) => onChange({ outcome })}>
        <option value="">Done and refused</option>
        <option value="done">Done</option>
        <option value="refused">Refused</option>
      </Choice>
      <Choice label="Order" value={filter.order} onChange={(order) => onChange({ order })}>
        <option value="newest">Newest first</option>
        <option value="oldest">Oldest first</option>
      </Choice>
    </div>
  );
}

interface ChoiceProps {
  label: string;
  value: string;
  disabled?: boolean;
  onChange: (value: string) => void;
  children: ReactNode;
}

function Choice({ label, value, disabled, onChange, children }: ChoiceProps) {
  return (
    <label className="font-medium">
      {label}
      <select value={value} disabled={disabled} onChange={(event) => onChange(event.target.value)} className={`${field} font-normal disabled:opacity-50`}>
        {children}
      </select>
    </label>
  );
}

// The box speaks Indian time, the address holds the exact moment.
function MomentBox({ label, value, onChange }: { label: string; value: string | undefined; onChange: (moment: string | undefined) => void }) {
  const shown = value ? `${dayOf(new Date(value))}T${timeOf(new Date(value))}` : "";
  return (
    <label className="font-medium">
      {label}
      <input
        type="datetime-local"
        value={shown}
        onChange={(event) => {
          const [day, time] = event.target.value.split("T");
          onChange(day && time ? istTime(day, time).toISOString() : undefined);
        }}
        className={`${field} font-normal`}
      />
    </label>
  );
}

function AmountBox({ label, value, onChange }: { label: string; value: number | undefined; onChange: (paise: string | undefined) => void }) {
  const inBox = value === undefined ? "" : String(value / 100);
  const [text, setText] = useState(inBox);
  useEffect(() => setText(inBox), [inBox]); // cleared from outside, or the back button
  const settled = useSettled(text, 500);
  useEffect(() => {
    if (settled !== text || settled === inBox) return;
    const rupees = Number(settled);
    onChange(settled && rupees >= 0 ? String(Math.round(rupees * 100)) : undefined);
  }, [settled]); // only when the typing stops
  return (
    <label className="font-medium">
      {label}
      <input type="number" min={0} inputMode="decimal" placeholder="Any" value={text} onChange={(event) => setText(event.target.value)} className={`${field} font-normal`} />
    </label>
  );
}
