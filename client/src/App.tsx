import type { CurrentUser } from "@fest/shared";
import { NavLink, Route, Routes, useLocation } from "react-router";
import { Avatar } from "./components/Avatar";
import { useCurrentUser, useLogout } from "./lib/auth";
import { LoginPage } from "./pages/LoginPage";
import { MembersPage } from "./pages/members/MembersPage";
import { RolesPage } from "./pages/roles/RolesPage";
import { VenuesPage } from "./pages/VenuesPage";

export function App() {
  const me = useCurrentUser();
  const section = useLocation().pathname.split("/")[1]; // "roles", "members", ...

  return (
    // The app fills the window exactly and only <main> scrolls, so the top bar stays put.
    // Both keep room for a scroll bar, so their contents always line up.
    <div className="flex h-dvh flex-col bg-slate-50 text-slate-900">
      <header className="shrink-0 overflow-hidden border-b border-slate-200 bg-white [scrollbar-gutter:stable]">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-4 px-4 py-3">
          <p className="shrink-0 text-lg font-semibold">Campus Fest</p>
          {me.data && <UserMenu user={me.data} />}
        </div>
        {me.data && <Navigation user={me.data} />}
      </header>
      {/* A new key for each section makes it start from the top instead of keeping the old scroll position */}
      <main key={section} className="relative min-h-0 flex-1 overflow-y-auto [scrollbar-gutter:stable]">
        {/* A page marked data-own-scroll fits the window and scrolls inside itself (not on phones) */}
        <div className="mx-auto max-w-4xl px-4 py-8 md:has-data-own-scroll:h-full">
          {me.isPending ? (
            <p role="status">Loading…</p>
          ) : me.isError ? (
            <p role="alert">Could not reach the server. Please refresh the page.</p>
          ) : me.data ? (
            <Pages user={me.data} />
          ) : (
            <LoginPage />
          )}
        </div>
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
      {user.permissions.canManageUsers && <Route path="/members" element={<MembersPage />} />}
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
        <>
          <NavLink to="/roles" className={linkClass}>
            Roles
          </NavLink>
          <NavLink to="/members" className={linkClass}>
            Members
          </NavLink>
        </>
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
