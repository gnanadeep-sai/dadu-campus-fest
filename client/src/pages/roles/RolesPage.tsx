import { LIMITS, type Role } from "@fest/shared";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { Link, NavLink, useNavigate, useParams } from "react-router";
import { useConfirm } from "../../components/ConfirmDialog";
import { DeleteIcon, LockIcon } from "../../components/icons";
import { deleteButton, fittedPage, pageTitle, panel, panelScroll } from "../../components/styles";
import { TextBox } from "../../components/TextBox";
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
      <p role="alert" className="text-danger-ink">
        {roles.error.message}
      </p>
    );
  }

  const selected = roleId ? roles.data.find((role) => role.id === roleId) : roles.data[0];

  return (
    <div ref={page} data-own-scroll className={fittedPage}>
      <div className={`${pageTitle} ${roleId ? "max-md:hidden" : ""}`}>
        <h1 className="text-xl font-bold">Roles</h1>
        <ImportButton />
      </div>
      <div className="gap-4 md:flex md:min-h-0 md:flex-1">
        <aside className={`${panel} md:flex md:w-56 md:shrink-0 ${roleId ? "max-md:hidden" : ""}`}>
          <RoleList roles={roles.data} selectedId={selected?.id} />
        </aside>
        {roleId && (
          <Link to="/roles" className="mb-4 inline-block text-sm text-brand-ink md:hidden">
            ← All roles
          </Link>
        )}
        <section className={`${panel} min-w-0 flex-1 md:flex ${roleId ? "" : "max-md:hidden"}`}>
          {selected ? (
            <RoleEditor key={selected.id} role={selected} tab={tab === "members" ? "members" : "permissions"} />
          ) : (
            <p className="p-4">This role no longer exists.</p>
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
      <div className="flex items-center justify-between border-b border-line-strong py-2 pr-2 pl-4">
        <h2 className="font-semibold">All roles</h2>
        <button
          type="button"
          aria-label="Add a role"
          aria-expanded={adding}
          onClick={() => setAdding(!adding)}
          className="flex size-9 items-center justify-center rounded-full text-2xl leading-none text-ink-soft hover:bg-chosen hover:text-ink"
        >
          {adding ? "×" : "+"}
        </button>
      </div>
      {adding && <NewRoleForm onDone={() => setAdding(false)} />}
      <ul className={`space-y-1 p-2 ${panelScroll}`}>
        {roles.map((role) => (
          <li key={role.id}>
            <Link
              to={`/roles/${role.id}`}
              aria-current={role.id === selectedId ? "true" : undefined}
              className={`flex items-center gap-3 rounded-md px-3 py-2 hover:bg-subtle ${
                role.id === selectedId ? "md:bg-chosen md:font-medium" : ""
              }`}
            >
              <RoleDot roleId={role.id} />
              <span className="truncate">{role.name}</span>
              {role.name === "admin" && <LockIcon />}
              <span className="ml-auto text-sm text-ink-faint">{role.memberCount}</span>
            </Link>
          </li>
        ))}
      </ul>
    </>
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
    <form onSubmit={handleSubmit} className="border-b border-line px-4 py-3">
      <label htmlFor="role-name" className="text-sm font-medium">
        New role
      </label>
      <div className="mt-1 flex gap-2">
        <TextBox
          id="role-name"
          value={name}
          onText={setName}
          limit={LIMITS.roleName}
          required
          autoFocus
          look="w-full min-w-0 rounded-md border border-line-strong bg-surface px-3 py-1.5"
        />
        <button
          type="submit"
          disabled={createRole.isPending}
          className="self-start rounded-md bg-brand px-3 py-1.5 font-semibold text-white hover:bg-brand-hover disabled:opacity-50"
        >
          Add
        </button>
      </div>
      {createRole.isError && (
        <p role="alert" className="mt-1 text-sm text-danger-ink">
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
      active ? "border-brand-ink text-brand-ink" : "border-transparent text-ink-soft hover:text-ink"
    }`;

  return (
    <>
      <div className="flex min-h-13 items-center justify-between gap-4 pr-2 pl-4">
        <h2 className="truncate text-lg font-semibold">Edit role: {role.name}</h2>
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
        <p role="alert" className="px-4 pb-2 text-sm text-danger-ink">
          {remove.error.message}
        </p>
      )}
      <nav aria-label="Role settings" className="mt-1 flex shrink-0 gap-6 border-b border-line-strong px-4">
        <NavLink to={`/roles/${role.id}`} end className={tabClass(tab === "permissions")}>
          Permissions
        </NavLink>
        <NavLink to={`/roles/${role.id}/members`} className={tabClass(tab === "members")}>
          Manage Members ({role.memberCount})
        </NavLink>
      </nav>
      <div key={tab} className={`${panelScroll} md:flex md:flex-col`}>
        {tab === "members" ? <MembersTab role={role} /> : <PermissionsTab role={role} />}
      </div>
    </>
  );
}
