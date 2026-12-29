import { type CurrentUser, isAttendee } from "@fest/shared";
import { Navigate, Route, Routes, useLocation } from "react-router";
import { BottomBar } from "./components/BottomBar";
import { TopBar } from "./components/TopBar";
import { useCurrentUser } from "./lib/auth";
import { ActivityPage } from "./pages/activity/ActivityPage";
import { AnnouncementsPage } from "./pages/announcements/AnnouncementsPage";
import { BookingsPage } from "./pages/bookings/BookingsPage";
import { ChooseNamePage } from "./pages/ChooseNamePage";
import { EventPage } from "./pages/events/EventPage";
import { PublicEventPage } from "./pages/events/PublicEventPage";
import { EventsPage } from "./pages/events/EventsPage";
import { GateHistoryPage } from "./pages/gate/GateHistoryPage";
import { GatePage } from "./pages/gate/GatePage";
import { AttendeePassPage } from "./pages/gate/AttendeePassPage";
import { MainGatePage } from "./pages/gate/MainGatePage";
import { GuestPassPage } from "./pages/guests/GuestPassPage";
import { GuestsPage } from "./pages/guests/GuestsPage";
import { HomePage } from "./pages/home/HomePage";
import { LoginPage } from "./pages/LoginPage";
import { MembersPage } from "./pages/members/MembersPage";
import { NotFoundPage } from "./pages/NotFoundPage";
import { SalesPage } from "./pages/payments/SalesPage";
import { ProfilePage } from "./pages/ProfilePage";
import { RolesPage } from "./pages/roles/RolesPage";
import { VenuesPage } from "./pages/venues/VenuesPage";
import { WalletPage } from "./pages/wallet/WalletPage";

export function App() {
  const me = useCurrentUser();
  const section = useLocation().pathname.split("/")[1]; // "roles", "members", ...

  const user = me.data?.needsName ? null : me.data;

  return (
    // The app fills the window exactly and only <main> scrolls, so the top bar stays put.
    // Both keep room for a scrollbar on the two sides, so the page is centred exactly behind popups.
    <div className="flex h-dvh flex-col bg-page text-ink">
      <TopBar user={user} />
      {/* A new key for each section makes it start from the top instead of keeping the old scroll position.
          "isolate" keeps everything in the page, such as sticky table headings, below the menus of the top bar */}
      <main key={section} className="relative isolate min-h-0 flex-1 overflow-y-auto [scrollbar-gutter:stable_both-edges]">
        {/* A page marked data-own-scroll fits the window and scrolls inside itself (not on phones).
            One marked data-wide is for comparing many things at once, so it gets more width */}
        <div className="mx-auto max-w-4xl px-4 py-5 has-data-wide:max-w-324 md:py-8 md:has-data-own-scroll:h-full">
          {section === "guest" ? (
            <GuestPassPage /> // for guests, who have no account
          ) : me.isPending ? (
            <p role="status">Loading…</p>
          ) : me.isError ? (
            <p role="alert">Could not reach the server. Please refresh the page.</p>
          ) : me.data?.needsName ? (
            <ChooseNamePage user={me.data} />
          ) : section === "e" ? (
            <PublicEventPage user={me.data} /> // a shared link, also for people without an account
          ) : me.data ? (
            <Pages user={me.data} />
          ) : (
            <LoginPage />
          )}
        </div>
      </main>
      {user && section !== "guest" && <BottomBar user={user} />}
    </div>
  );
}

// Which page belongs to which address. Pages a person may not use are left out here
// for convenience; the server is what really refuses them.
function Pages({ user }: { user: CurrentUser }) {
  return (
    <Routes>
      <Route path="/" element={<HomePage user={user} />} />
      <Route path="/venues" element={<VenuesPage user={user} />} />
      {(user.permissions.canRequestRooms || user.permissions.canApproveBookings) && (
        <Route path="/bookings/:tab?" element={<BookingsPage user={user} />} />
      )}
      {user.permissions.canUseWallet && <Route path="/wallet" element={<WalletPage user={user} />} />}
      {user.permissions.canRedeemCoupons && <Route path="/payments" element={<SalesPage user={user} />} />}
      {user.permissions.canRedeemCoupons && <Route path="/earnings" element={<Navigate to="/payments" replace />} />}
      <Route path="/events/:tab?" element={<EventsPage user={user} />} />
      {user.permissions.canManageEvents && <Route path="/event/:eventId" element={<EventPage user={user} />} />}
      {/* For the club of the event and its helpers. The server knows who they are */}
      <Route path="/check-in/:eventId" element={<GatePage />} />
      {user.permissions.canManageUsers && <Route path="/guests/:tab?" element={<GuestsPage user={user} />} />}
      {user.permissions.canCheckInGuests && <Route path="/main-gate/:direction?" element={<MainGatePage user={user} />} />}
      {user.permissions.canSeeGateHistory && <Route path="/main-gate/history/:tab?" element={<GateHistoryPage user={user} />} />}
      {isAttendee(user.role) && <Route path="/gate-pass" element={<AttendeePassPage />} />}
      <Route path="/announcements" element={<AnnouncementsPage user={user} />} />
      <Route path="/profile" element={<ProfilePage user={user} />} />
      {user.permissions.canManageUsers && <Route path="/log" element={<ActivityPage />} />}
      {user.permissions.canManageUsers && <Route path="/members" element={<MembersPage user={user} />} />}
      {user.permissions.canManageUsers && <Route path="/roles/:roleId?/:tab?" element={<RolesPage user={user} />} />}
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
