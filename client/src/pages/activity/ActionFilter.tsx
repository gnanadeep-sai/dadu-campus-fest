import { type Action, activityActions, activityGroups, activityLabels } from "@fest/shared";
import { useState } from "react";
import { FilterIcon } from "../../components/icons";
import { Popover } from "../../components/Popover";
import { FilterButtons, Tick } from "../../components/Tick";

const groups = Object.entries(activityGroups).map(([name, actions]) => ({ name, actions: Object.keys(actions) as Action[] }));

interface ActionFilterProps {
  chosen: Action[]; // empty means everything
  onChange: (actions: Action[]) => void;
}

// Every kind of action, in groups. Works like the role filter on the Members page.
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
          onCancel={close}
          onApply={(actions) => {
            onChange(actions);
            close();
          }}
        />
      )}
    </Popover>
  );
}

interface ChoicesProps {
  chosen: Action[];
  onCancel: () => void;
  onApply: (actions: Action[]) => void;
}

function Choices({ chosen, onCancel, onApply }: ChoicesProps) {
  const [ticked, setTicked] = useState(chosen.length > 0 ? chosen : activityActions);
  const has = (action: Action) => ticked.includes(action);
  const allTicked = ticked.length === activityActions.length;

  function toggle(actions: Action[]) {
    const others = ticked.filter((one) => !actions.includes(one));
    setTicked(actions.every(has) ? others : [...others, ...actions]);
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onApply(allTicked ? [] : ticked);
      }}
    >
      <div className="max-h-80 overflow-y-auto rounded-md border border-line p-2">
        <Tick label={`(${allTicked ? "Deselect" : "Select"} all)`} autoFocus ticked={allTicked} partly={ticked.length > 0 && !allTicked} onToggle={() => toggle(activityActions)} />
        {groups.map(({ name, actions }) => {
          const count = actions.filter(has).length;
          return (
            <fieldset key={name} className="mt-2">
              <Tick label={name} strong ticked={count === actions.length} partly={count > 0 && count < actions.length} onToggle={() => toggle(actions)} />
              {actions.length > 1 &&
                actions.map((action) => (
                  <div key={action} className="pl-6">
                    <Tick label={activityLabels[action]} ticked={has(action)} onToggle={() => toggle([action])} />
                  </div>
                ))}
            </fieldset>
          );
        })}
      </div>
      <FilterButtons disabled={ticked.length === 0} onCancel={onCancel} />
    </form>
  );
}
