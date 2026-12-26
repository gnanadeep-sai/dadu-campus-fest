import type { Role } from "@fest/shared";
import { type FormEvent, useState } from "react";
import { Link, NavLink, useNavigate, useParams } from "react-router";
import { useCreateRole, useDeleteRole, useRoles } from "../../lib/roles";
import { MembersTab } from "./MembersTab";
import { PermissionsTab } from "./PermissionsTab";

// The address says what is open: /roles/<role id>/members. So refresh and back work.
// On a phone only one side fits: the list first, then the role you tap.
export function RolesPage() {
  const { roleId, tab } = useParams();
  const roles = useRoles();

  if (roles.isPending) return <p role="status">Loading roles…</p>;
  if (roles.isError) {
    return (
      <p role="alert" className="text-red-700">
        {roles.error.message}
      </p>
    );
  }

  const selected = roleId ? roles.data.find((role) => role.id === roleId) : roles.data[0];

  return (
    <div className="gap-8 md:flex">
      <aside className={`md:block md:w-56 md:shrink-0 ${roleId ? "hidden" : ""}`}>
        <RoleList roles={roles.data} selectedId={selected?.id} />
      </aside>
      <section className={`min-w-0 flex-1 md:block ${roleId ? "" : "hidden"}`}>
        <Link to="/roles" className="mb-4 inline-block text-sm text-indigo-700 md:hidden">
          ← All roles
        </Link>
        {selected ? (
          <RoleEditor key={selected.id} role={selected} tab={tab === "members" ? "members" : "permissions"} />
        ) : (
          <p>This role no longer exists.</p>
        )}
      </section>
    </div>
  );
}

function RoleList({ roles, selectedId }: { roles: Role[]; selectedId: string | undefined }) {
  const [adding, setAdding] = useState(false);

  return (
    <>
      <div className="mb-3 flex items-center justify-between">
        <h1 className="text-xl font-semibold">Roles</h1>
        <button
          type="button"
          aria-label="Add a role"
          aria-expanded={adding}
          onClick={() => setAdding(!adding)}
          className="flex size-9 items-center justify-center rounded-md text-2xl leading-none hover:bg-slate-200"
        >
          {adding ? "×" : "+"}
        </button>
      </div>
      {adding && <NewRoleForm onDone={() => setAdding(false)} />}
      <ul className="space-y-1">
        {roles.map((role, index) => (
          <li key={role.id}>
            <Link
              to={`/roles/${role.id}`}
              aria-current={role.id === selectedId ? "true" : undefined}
              className={`flex items-center gap-3 rounded-md px-3 py-2 hover:bg-slate-200 ${
                role.id === selectedId ? "md:bg-slate-200 md:font-medium" : ""
              }`}
            >
              <span aria-hidden="true" className={`size-3 shrink-0 rounded-full ${colours[index % colours.length]}`} />
              <span className="truncate">{role.name}</span>
              {role.name === "admin" && <LockIcon />}
              <span className="ml-auto text-sm text-slate-500">{role.memberCount}</span>
            </Link>
          </li>
        ))}
      </ul>
      <Link
        to="/roles/import"
        className="mt-4 block rounded-md border border-slate-300 bg-white px-3 py-2 text-center text-sm font-medium hover:bg-slate-100"
      >
        Upload people (CSV)
      </Link>
    </>
  );
}

const colours = ["bg-rose-500", "bg-amber-500", "bg-emerald-500", "bg-sky-500", "bg-violet-500", "bg-pink-500"];

function LockIcon() {
  return (
    <svg viewBox="0 0 16 16" role="img" aria-label="Cannot be edited" className="size-3.5 shrink-0 fill-slate-500">
      <path d="M8 1a3.5 3.5 0 0 0-3.5 3.5V7H4a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V8a1 1 0 0 0-1-1h-.5V4.500A3.500 3.500 0 0 0 8 1Zm2 6H6V4.500a2 2 0 1 1 4 0V7Z" />
    </svg>
  );
}

function NewRoleForm({ onDone }: { onDone: () => void }) {
  const [name, setName] = useState("");
  const createRole = useCreateRole();
  const navigate = useNavigate();

  function handleSubmit(event: FormEvent) {
    event.preventDefault(); // stop the browser from reloading the page
    createRole.mutate(name, {
      onSuccess: (role) => {
        onDone();
        navigate(`/roles/${role.id}`);
      },
    });
  }

  return (
    <form onSubmit={handleSubmit} className="mb-3">
      <label htmlFor="role-name" className="text-sm font-medium">
        New role
      </label>
      <div className="mt-1 flex gap-2">
        <input
          id="role-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={30}
          required
          autoFocus
          className="w-full min-w-0 rounded-md border border-slate-300 bg-white px-3 py-1.5"
        />
        <button
          type="submit"
          disabled={createRole.isPending}
          className="rounded-md bg-indigo-600 px-3 py-1.5 font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
        >
          Add
        </button>
      </div>
      {createRole.isError && (
        <p role="alert" className="mt-1 text-sm text-red-700">
          {createRole.error.message}
        </p>
      )}
    </form>
  );
}

function RoleEditor({ role, tab }: { role: Role; tab: "permissions" | "members" }) {
  const remove = useDeleteRole(role.id);
  const navigate = useNavigate();

  const tabClass = (active: boolean) =>
    `border-b-2 pb-2 font-medium ${
      active ? "border-indigo-600 text-indigo-700" : "border-transparent text-slate-600 hover:text-slate-900"
    }`;

  return (
    <>
      <div className="flex items-center justify-between gap-4">
        <h2 className="truncate text-xl font-semibold">Edit role: {role.name}</h2>
        {!role.builtIn && (
          <button
            type="button"
            disabled={remove.isPending}
            onClick={() => {
              if (window.confirm(`Delete the role "${role.name}"?`)) {
                remove.mutate(undefined, { onSuccess: () => navigate("/roles") });
              }
            }}
            className="shrink-0 text-sm text-red-700 hover:underline disabled:opacity-50"
          >
            Delete role
          </button>
        )}
      </div>
      {remove.isError && (
        <p role="alert" className="mt-2 text-sm text-red-700">
          {remove.error.message}
        </p>
      )}
      <nav aria-label="Role settings" className="mt-4 mb-4 flex gap-6 border-b border-slate-200">
        <NavLink to={`/roles/${role.id}`} end className={tabClass(tab === "permissions")}>
          Permissions
        </NavLink>
        <NavLink to={`/roles/${role.id}/members`} className={tabClass(tab === "members")}>
          Manage Members ({role.memberCount})
        </NavLink>
      </nav>
      {tab === "members" ? <MembersTab role={role} /> : <PermissionsTab role={role} />}
    </>
  );
}
