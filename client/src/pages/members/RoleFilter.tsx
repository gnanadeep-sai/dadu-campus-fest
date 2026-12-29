import { LIMITS, type Role } from "@fest/shared";
import { useState } from "react";
import { FilterIcon } from "../../components/icons";
import { Popover } from "../../components/Popover";
import { FilterButtons, Tick } from "../../components/Tick";
import { RoleDot } from "../roles/RoleDot";
import { searchRoles } from "../roles/RolePicker";

interface RoleFilterProps {
  roles: Role[];
  chosen: string[]; // role ids; empty means every role
  onChange: (roleIds: string[]) => void;
}

// Works like the filter on an Excel column: nothing changes until OK is pressed.
export function RoleFilter({ roles, chosen, onChange }: RoleFilterProps) {
  const active = chosen.length > 0;

  return (
    <Popover
      label={active ? `Filter by role, ${chosen.length} chosen` : "Filter by role"}
      trigger={
        <>
          <FilterIcon filled={active} />
          <span className="hidden sm:inline">Role</span>
          {active && `(${chosen.length})`}
        </>
      }
      triggerClass={`flex h-10 items-center gap-2 rounded-md border px-3 font-medium ${
        active
          ? "border-brand-ink bg-brand-tint text-brand-ink"
          : "border-line-strong bg-surface hover:bg-subtle"
      }`}
      wrapperClass="relative shrink-0"
      panelClass="right-0"
    >
      {(close) => (
        <FilterMenu
          roles={roles}
          chosen={chosen}
          onCancel={close}
          onApply={(roleIds) => {
            onChange(roleIds);
            close();
          }}
        />
      )}
    </Popover>
  );
}

interface FilterMenuProps {
  roles: Role[];
  chosen: string[];
  onCancel: () => void;
  onApply: (roleIds: string[]) => void;
}

function FilterMenu({ roles, chosen, onCancel, onApply }: FilterMenuProps) {
  const [search, setSearch] = useState("");
  const [ticked, setTicked] = useState(chosen.length > 0 ? chosen : roles.map(({ id }) => id));

  const visible = searchRoles(roles, search);
  const visibleTicked = visible.filter(({ id }) => ticked.includes(id));
  const allTicked = visible.length > 0 && visibleTicked.length === visible.length;

  function toggle(id: string) {
    setTicked(ticked.includes(id) ? ticked.filter((other) => other !== id) : [...ticked, id]);
  }

  function toggleAll() {
    const hidden = ticked.filter((id) => !visible.some((role) => role.id === id));
    setTicked(allTicked ? hidden : [...hidden, ...visible.map(({ id }) => id)]);
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        // As in Excel, searching and pressing OK keeps only what the search shows.
        onApply(visibleTicked.length === roles.length ? [] : visibleTicked.map(({ id }) => id));
      }}
    >
      <input
        type="search"
        aria-label="Search roles"
        placeholder="Search"
        value={search}
        maxLength={LIMITS.search}
        onChange={(event) => setSearch(event.target.value)}
        autoFocus
        className="w-full rounded-md border border-line-strong px-2 py-1.5"
      />
      <div className="mt-2 max-h-60 overflow-y-auto rounded-md border border-line p-1">
        {visible.length === 0 ? (
          <p className="p-1 text-ink-soft">No matching roles</p>
        ) : (
          <Tick
            label={`(${allTicked ? "Deselect" : "Select"} all${search.trim() ? " search results" : ""})`}
            ticked={allTicked}
            partly={visibleTicked.length > 0 && !allTicked}
            onToggle={toggleAll}
          />
        )}
        {visible.map(({ id, name, memberCount }) => (
          <Tick
            key={id}
            label={
              <>
                <RoleDot roleId={id} />
                <span className="truncate">{name}</span>
                <span className="ml-auto text-ink-faint">{memberCount}</span>
              </>
            }
            ticked={ticked.includes(id)}
            onToggle={() => toggle(id)}
          />
        ))}
      </div>
      <FilterButtons disabled={visibleTicked.length === 0} onCancel={onCancel} />
    </form>
  );
}
