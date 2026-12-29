import { type CurrentUser, isAttendee, isGateOnly, isStallOnly } from "@fest/shared";
import type { menuIcons } from "../components/icons";
import { gateHome } from "./main-gate";

export interface SectionTab {
  to: string;
  label: string;
  end?: boolean; // only this exact address, because other tabs start with it too
  isCurrent?: boolean; // open although the address is another one, which shows the same
}

export interface Section {
  label: string;
  icon: keyof typeof menuIcons;
  tabs: SectionTab[];
  covers: string[]; // the first words of all its addresses, to know when it is open
}

const only = <T extends { show: boolean }>(list: T[]) => list.filter(({ show }) => show).map(({ show: _, ...rest }) => rest);

// The parts of the app this person may use, grouped by job. The menu shows the sections, and each
// page shows the tabs of its own section. The server is what really refuses people.
export function sectionsFor(user: CurrentUser): Section[] {
  const { permissions } = user;
  const isStall = isStallOnly(permissions);
  const isGate = isGateOnly(permissions);
  const seesFest = !isStall && !isGate;
  const { canRequestRooms, canApproveBookings, canCheckInGuests, canSeeGateHistory, canManageUsers, canUseWallet, canRedeemCoupons } = permissions;

  const wallet = { to: "/wallet", label: "Wallet", show: canUseWallet };
  // For a stall, "/" is this page
  const sales = { to: isStall ? "/" : "/payments", label: "Sales", end: true, show: canRedeemCoupons };
  const money: Section[] = canManageUsers
    ? [{ label: "Money", icon: "wallet", tabs: only([wallet, sales]), covers: ["wallet", "payments"] }]
    : [
        { label: "Wallet", icon: "wallet", tabs: only([wallet]), covers: ["wallet"] },
        { label: "Sales", icon: "sales", tabs: only([sales]), covers: ["payments"] },
      ];

  const hasBookings = canRequestRooms || canApproveBookings;
  const sections: Section[] = [
    { label: permissions.canViewDashboard ? "Dashboard" : "Home", icon: "home", tabs: only([{ to: "/", label: "Home", end: true, show: seesFest }]), covers: [] },
    { label: "Events", icon: "calendar", tabs: only([{ to: "/events", label: "Events", show: seesFest }]), covers: ["events", "event", "check-in"] },
    {
      label: hasBookings ? "Rooms" : "Venues",
      icon: "room",
      tabs: only([
        { to: "/venues", label: "Calendar", show: seesFest },
        { to: "/bookings/requests", label: "Requests", show: canApproveBookings },
        { to: "/bookings/mine", label: "My requests", show: canRequestRooms },
        { to: "/bookings/decided", label: "Decided", show: canApproveBookings },
        { to: "/bookings/no-room", label: "No room yet", show: canApproveBookings },
      ]),
      covers: ["venues", "bookings"],
    },
    {
      label: isGate ? "Main gate" : "Gate",
      icon: "gate",
      tabs: only([
        { to: gateHome(user), label: "Scan", end: true, show: canCheckInGuests },
        { to: "/main-gate/history", label: "History", show: canSeeGateHistory },
        { to: "/guests", label: "Guests", show: canManageUsers },
      ]),
      covers: ["main-gate", "guests"],
    },
    { label: "Gate pass", icon: "pass", tabs: only([{ to: "/gate-pass", label: "Gate pass", show: isAttendee(user.role) }]), covers: ["gate-pass"] },
    ...money,
    {
      label: "People",
      icon: "person",
      tabs: only([
        { to: "/members", label: "Members", show: canManageUsers },
        { to: "/roles", label: "Roles", show: canManageUsers },
      ]),
      covers: ["members", "roles"],
    },
    { label: "Log", icon: "list", tabs: only([{ to: "/log", label: "Log", show: canManageUsers }]), covers: ["log"] },
  ];
  return sections.filter(({ tabs }) => tabs.length > 0);
}

export function isOpen({ tabs, covers }: Section, pathname: string) {
  const first = pathname.split("/")[1] ?? "";
  return first === "" ? tabs[0]?.to === "/" : covers.includes(first);
}
