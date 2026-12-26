import type { CurrentUser } from "@fest/shared";
import { NavLink, Route, Routes } from "react-router";
import { Avatar } from "./components/Avatar";
import { useCurrentUser, useLogout } from "./lib/auth";
import { LoginPage } from "./pages/LoginPage";
import { ImportPage } from "./pages/roles/ImportPage";
import { RolesPage } from "./pages/roles/RolesPage";
import { VenuesPage } from "./pages/VenuesPage";

export function App() {
  const me = useCurrentUser();

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-4 px-4 py-3">
          <p className="shrink-0 text-lg font-semibold">Campus Fest</p>
          {me.data && <UserMenu user={me.data} />}
        </div>
        {me.data && <Navigation user={me.data} />}
      </header>
      <main className="mx-auto max-w-4xl px-4 py-8">
        {me.isPending ? (
          <p role="status">Loading…</p>
        ) : me.isError ? (
          <p role="alert">Could not reach the server. Please refresh the page.</p>
        ) : me.data ? (
          <Pages user={me.data} />
        ) : (
          <LoginPage />
        )}
      </main>
    </div>
  );
}

// Which page belongs to which address. Pages a person may not use are left out here
// for convenience; the server is what really refuses them.
function Pages({ user }: { user: CurrentUser }) {
  return (
    <Routes>
      <Route path="/" element={<VenuesPage />} />
      {user.permissions.canManageUsers && <Route path="/roles/import" element={<ImportPage />} />}
      {user.permissions.canManageUsers && <Route path="/roles/:roleId?/:tab?" element={<RolesPage />} />}
      <Route path="*" element={<p>This page does not exist, or you do not have access to it.</p>} />
    </Routes>
  );
}

function Navigation({ user }: { user: CurrentUser }) {
  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `border-b-2 px-1 py-2 text-sm font-medium ${
      isActive ? "border-indigo-600 text-indigo-700" : "border-transparent text-slate-600 hover:text-slate-900"
    }`;
  return (
    <nav aria-label="Main" className="mx-auto flex max-w-4xl gap-6 px-4">
      <NavLink to="/" className={linkClass}>
        Venues
      </NavLink>
      {user.permissions.canManageUsers && (
        <NavLink to="/roles" className={linkClass}>
          Roles
        </NavLink>
      )}
    </nav>
  );
}

function UserMenu({ user }: { user: CurrentUser }) {
  const logout = useLogout();
  return (
    <div className="flex min-w-0 items-center gap-3">
      <Avatar displayName={user.displayName} pictureUrl={user.pictureUrl} />
      <div className="min-w-0 text-sm leading-tight">
        <p className="truncate font-medium">{user.displayName}</p>
        <p className="text-slate-600">{user.role}</p>
      </div>
      <button
        type="button"
        onClick={() => logout.mutate()}
        disabled={logout.isPending}
        className="shrink-0 rounded-md border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-100 disabled:opacity-50"
      >
        {logout.isError ? "Try again" : "Log out"}
      </button>
    </div>
  );
}
