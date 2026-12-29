import { type CurrentUser, isAttendee, isGateOnly, isStallOnly } from "@fest/shared";
import { Navigate, Route, Routes, useLocation } from "react-router";
import { gateHome, TopBar } from "./components/TopBar";
import { useCurrentUser } from "./lib/auth";
import { BookingsPage } from "./pages/bookings/BookingsPage";
import { ChooseNamePage } from "./pages/ChooseNamePage";
import { DashboardPage } from "./pages/dashboard/DashboardPage";
import { EventPage } from "./pages/events/EventPage";
import { EventsPage } from "./pages/events/EventsPage";
import { GateHistoryPage } from "./pages/gate/GateHistoryPage";
import { GatePage } from "./pages/gate/GatePage";
import { AttendeePassPage } from "./pages/gate/AttendeePassPage";
import { MainGatePage } from "./pages/gate/MainGatePage";
import { GuestPassPage } from "./pages/guests/GuestPassPage";
import { GuestsPage } from "./pages/guests/GuestsPage";
import { LoginPage } from "./pages/LoginPage";
import { MembersPage } from "./pages/members/MembersPage";
import { EarningsPage } from "./pages/payments/EarningsPage";
import { PaymentsPage } from "./pages/payments/PaymentsPage";
import { ProfilePage } from "./pages/ProfilePage";
import { RolesPage } from "./pages/roles/RolesPage";
import { VenuesPage } from "./pages/venues/VenuesPage";
import { WalletPage } from "./pages/wallet/WalletPage";

export function App() {
  const me = useCurrentUser();
  const section = useLocation().pathname.split("/")[1]; // "roles", "members", ...

  return (
    // The app fills the window exactly and only <main> scrolls, so the top bar stays put.
    <div className="flex h-dvh flex-col bg-page text-ink">
      <TopBar user={me.data?.needsName ? null : me.data} />
      {/* A new key for each section makes it start from the top instead of keeping the old scroll position */}
      <main key={section} className="relative min-h-0 flex-1 overflow-y-auto [scrollbar-gutter:stable]">
        {/* A page marked data-own-scroll fits the window and scrolls inside itself (not on phones) */}
        <div className="mx-auto max-w-4xl px-4 py-8 md:has-data-own-scroll:h-full">
          {section === "guest" ? (
            <GuestPassPage /> // for guests, who have no account
          ) : me.isPending ? (
            <p role="status">Loading…</p>
          ) : me.isError ? (
            <p role="alert">Could not reach the server. Please refresh the page.</p>
          ) : me.data?.needsName ? (
            <ChooseNamePage user={me.data} />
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

// Someone with a single job starts at the page for it.
function HomePage({ user }: { user: CurrentUser }) {
  if (isStallOnly(user.permissions)) return <Navigate to="/payments" replace />;
  if (isGateOnly(user.permissions)) return <Navigate to={gateHome(user)} replace />;
  return <VenuesPage user={user} />;
}

// Which page belongs to which address. Pages a person may not use are left out here
// for convenience; the server is what really refuses them.
function Pages({ user }: { user: CurrentUser }) {
  return (
    <Routes>
      <Route path="/" element={<HomePage user={user} />} />
      {user.permissions.canViewDashboard && <Route path="/dashboard" element={<DashboardPage user={user} />} />}
      {(user.permissions.canRequestRooms || user.permissions.canApproveBookings) && (
        <Route path="/bookings/:tab?" element={<BookingsPage user={user} />} />
      )}
      {user.permissions.canUseWallet && <Route path="/wallet" element={<WalletPage />} />}
      {user.permissions.canRedeemCoupons && <Route path="/payments" element={<PaymentsPage />} />}
      {user.permissions.canRedeemCoupons && <Route path="/earnings" element={<EarningsPage user={user} />} />}
      <Route path="/events/:tab?" element={<EventsPage user={user} />} />
      {user.permissions.canManageEvents && <Route path="/event/:eventId" element={<EventPage user={user} />} />}
      {/* For the club of the event and its helpers. The server knows who they are */}
      <Route path="/check-in/:eventId" element={<GatePage />} />
      {user.permissions.canManageUsers && <Route path="/guests/:tab?" element={<GuestsPage />} />}
      {user.permissions.canCheckInGuests && <Route path="/main-gate/:direction?" element={<MainGatePage user={user} />} />}
      {user.permissions.canSeeGateHistory && <Route path="/main-gate/history/:tab?" element={<GateHistoryPage user={user} />} />}
      {isAttendee(user.role) && <Route path="/gate-pass" element={<AttendeePassPage />} />}
      <Route path="/profile" element={<ProfilePage user={user} />} />
      {user.permissions.canManageUsers && <Route path="/members" element={<MembersPage />} />}
      {user.permissions.canManageUsers && <Route path="/roles/:roleId?/:tab?" element={<RolesPage />} />}
      <Route path="*" element={<p>This page does not exist, or you do not have access to it.</p>} />
    </Routes>
  );
}
