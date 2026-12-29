import { type Action, activityGroups, activityLabels } from "@fest/shared";
import { useState } from "react";
import { FilterIcon } from "../../components/icons";
import { Popover } from "../../components/Popover";

const groups = Object.entries(activityGroups).map(([name, actions]) => ({ name, actions: Object.keys(actions) as Action[] }));

interface ActionFilterProps {
  chosen: Action[]; // empty means everything
  onChange: (actions: Action[]) => void;
}

// Every kind of action, in groups. Ticking the name of a group ticks all of it.
export function ActionFilter({ chosen, onChange }: ActionFilterProps) {
  const active = chosen.length > 0;
  return (
    <Popover
      label={active ? `Filter by action, ${chosen.length} chosen` : "Filter by action"}
      trigger={
        <>
          <FilterIcon filled={active} />
          Actions
          {active && ` (${chosen.length})`}
        </>
      }
      triggerClass={`flex h-10 items-center gap-2 rounded-md border px-3 font-medium whitespace-nowrap ${
        active ? "border-brand-ink bg-brand-tint text-brand-ink" : "border-line-strong bg-surface hover:bg-subtle"
      }`}
      wrapperClass="relative shrink-0"
      width="w-72"
      panelClass="left-0 sm:right-0 sm:left-auto"
    >
      {(close) => (
        <Choices
          chosen={chosen}
          onApply={(actions) => {
            onChange(actions);
            close();
          }}
        />
      )}
    </Popover>
  );
}

function Choices({ chosen, onApply }: { chosen: Action[]; onApply: (actions: Action[]) => void }) {
  const [ticked, setTicked] = useState(chosen);
  const set = (actions: readonly Action[], on: boolean) => setTicked([...ticked.filter((one) => !actions.includes(one)), ...(on ? actions : [])]);

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onApply(ticked);
      }}
    >
      <div className="max-h-80 overflow-y-auto rounded-md border border-line p-2">
        {groups.map(({ name, actions }, i) => {
          const count = actions.filter((action) => ticked.includes(action)).length;
          return (
            <fieldset key={name} className="mb-2">
              <Tick label={name} strong first={i === 0} ticked={count === actions.length} partly={count > 0 && count < actions.length} onChange={(on) => set(actions, on)} />
              {actions.length > 1 &&
                actions.map((action) => (
                  <div key={action} className="pl-6">
                    <Tick label={activityLabels[action]} ticked={ticked.includes(action)} onChange={(on) => set([action], on)} />
                  </div>
                ))}
            </fieldset>
          );
        })}
      </div>
      <div className="mt-3 flex justify-end gap-2">
        <button type="button" onClick={() => setTicked([])} disabled={ticked.length === 0} className="rounded-md border border-line-strong px-3 py-1.5 hover:bg-subtle disabled:opacity-50">
          Clear
        </button>
        <button type="submit" className="rounded-md bg-brand px-4 py-1.5 font-semibold text-white hover:bg-brand-hover">
          Show
        </button>
      </div>
    </form>
  );
}

interface TickProps {
  label: string;
  strong?: boolean;
  first?: boolean; // takes the keyboard when the panel opens, so that Escape closes it
  ticked: boolean;
  partly?: boolean;
  onChange: (on: boolean) => void;
}

function Tick({ label, strong, first, ticked, partly = false, onChange }: TickProps) {
  return (
    <label className={`flex cursor-pointer items-center gap-2 rounded px-1 py-1 hover:bg-subtle ${strong ? "font-medium" : ""}`}>
      <input
        type="checkbox"
        autoFocus={first}
        checked={ticked}
        // The dash shown when only some are ticked can be set only from code, not in HTML.
        ref={(box) => {
          if (box) box.indeterminate = partly;
        }}
        onChange={(event) => onChange(event.target.checked)}
        className="size-4 shrink-0 accent-tick"
      />
      {label}
    </label>
  );
}
