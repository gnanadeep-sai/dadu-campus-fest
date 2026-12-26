import type { Role } from "@fest/shared";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { Link, NavLink, useNavigate, useParams } from "react-router";
import { useConfirm } from "../../components/ConfirmDialog";
import { DeleteIcon, LockIcon } from "../../components/icons";
import { deleteButton } from "../../components/styles";
import { useCreateRole, useDeleteRole, useRoles } from "../../lib/roles";
import { ImportButton } from "./ImportDialog";
import { MembersTab } from "./MembersTab";
import { PermissionsTab } from "./PermissionsTab";
import { RoleDot } from "./RoleDot";

// The address says what is open: /roles/<role id>/members. So refresh and back work.
// On a phone only one side fits: the list first, then the role you tap.
export function RolesPage() {
  const { roleId, tab } = useParams();
  const roles = useRoles();
  const page = useRef<HTMLDivElement>(null);

  // On a phone the list and the role share one scroll bar, so start each role from the top.
  useEffect(() => {
    page.current?.closest("main")?.scrollTo(0, 0);
  }, [roleId]);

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
    <div ref={page} data-own-scroll className="flex flex-col md:h-full">
      <div className={`mb-6 shrink-0 items-center justify-between gap-4 md:flex ${roleId ? "hidden" : "flex"}`}>
        <h1 className="text-xl font-semibold">Roles</h1>
        <ImportButton />
      </div>
      <div className="gap-8 md:flex md:min-h-0 md:flex-1">
        <aside className={`md:flex md:w-56 md:shrink-0 md:flex-col ${roleId ? "hidden" : ""}`}>
          <RoleList roles={roles.data} selectedId={selected?.id} />
        </aside>
        <section className={`min-w-0 flex-1 md:flex md:flex-col ${roleId ? "" : "hidden"}`}>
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
    </div>
  );
}

function RoleList({ roles, selectedId }: { roles: Role[]; selectedId: string | undefined }) {
  const [adding, setAdding] = useState(false);

  return (
    <>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-medium">All roles</h2>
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
      <ul className={`space-y-1 ${scrollArea}`}>
        {roles.map((role) => (
          <li key={role.id}>
            <Link
              to={`/roles/${role.id}`}
              aria-current={role.id === selectedId ? "true" : undefined}
              className={`flex items-center gap-3 rounded-md px-3 py-2 hover:bg-slate-200 ${
                role.id === selectedId ? "md:bg-slate-200 md:font-medium" : ""
              }`}
            >
              <RoleDot roleId={role.id} />
              <span className="truncate">{role.name}</span>
              {role.name === "admin" && <LockIcon />}
              <span className="ml-auto text-sm text-slate-500">{role.memberCount}</span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

// Scrolls on its own beside the other column. The small padding keeps focus outlines and
// the scroll bar from touching the contents.
const scrollArea = "relative md:-ml-1 md:min-h-0 md:flex-1 md:overflow-y-auto md:py-1 md:pr-3 md:pl-1";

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
  const confirm = useConfirm();
  const remove = useDeleteRole(role.id);
  const navigate = useNavigate();

  const tabClass = (active: boolean) =>
    `border-b-2 pb-2 font-medium ${
      active ? "border-indigo-600 text-indigo-700" : "border-transparent text-slate-600 hover:text-slate-900"
    }`;

  return (
    <>
      <div className="flex min-h-9 items-center justify-between gap-4">
        <h2 className="truncate text-xl font-semibold">Edit role: {role.name}</h2>
        {!role.builtIn && (
          <button
            type="button"
            aria-label={`Delete role ${role.name}`}
            title="Delete role"
            disabled={remove.isPending}
            onClick={async () => {
              if (await confirm({ title: `Delete the role "${role.name}"?`, action: "Delete", danger: true })) {
                remove.mutate(undefined, { onSuccess: () => navigate("/roles") });
              }
            }}
            className={deleteButton}
          >
            <DeleteIcon />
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
      <div key={tab} className={scrollArea}>
        {tab === "members" ? <MembersTab role={role} /> : <PermissionsTab role={role} />}
      </div>
    </>
  );
}
