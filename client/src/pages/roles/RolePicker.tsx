import { LIMITS, type Role } from "@fest/shared";
import { type ReactNode, useState } from "react";
import { Popover } from "../../components/Popover";
import { RoleDot } from "./RoleDot";

interface RolePickerProps {
  label: string;
  trigger: ReactNode;
  triggerClass: string;
  panelClass: string;
  roles: Role[];
  disabled: boolean;
  onChoose: (role: Role) => void;
}

// A button that opens a searchable list of roles and hands back the one that is clicked.
export function RolePicker({ roles, onChoose, ...popover }: RolePickerProps) {
  return (
    <Popover {...popover}>
      {(close) => (
        <RoleChoices
          roles={roles}
          onChoose={(role) => {
            close();
            onChoose(role);
          }}
        />
      )}
    </Popover>
  );
}

function RoleChoices({ roles, onChoose }: { roles: Role[]; onChoose: (role: Role) => void }) {
  const [search, setSearch] = useState("");
  const visible = searchRoles(roles, search);
  const [first] = visible;

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        // Enter chooses the role only when there is no doubt which one is meant.
        if (first && visible.length === 1) onChoose(first);
      }}
    >
      <input
        type="search"
        aria-label="Search roles"
        placeholder="Search roles"
        value={search}
        maxLength={LIMITS.search}
        onChange={(event) => setSearch(event.target.value)}
        autoFocus
        className="w-full rounded-md border border-line-strong px-2 py-1.5"
      />
      <ul className="mt-2 max-h-60 overflow-y-auto">
        {visible.map((role) => (
          <li key={role.id}>
            <button
              type="button"
              onClick={() => onChoose(role)}
              className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left hover:bg-subtle"
            >
              <RoleDot roleId={role.id} />
              <span className="truncate">{role.name}</span>
            </button>
          </li>
        ))}
      </ul>
      {visible.length === 0 && <p className="px-2 py-1.5 text-ink-soft">No matching roles</p>}
    </form>
  );
}

export function searchRoles(roles: Role[], search: string) {
  const wanted = search.trim().toLowerCase();
  return roles.filter(({ name }) => name.toLowerCase().includes(wanted));
}
