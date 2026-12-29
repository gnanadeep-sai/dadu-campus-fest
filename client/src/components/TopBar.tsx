import { type CurrentUser, isAttendee, isGateOnly, isStallOnly } from "@fest/shared";
import { type PointerEvent, type ReactNode, useRef, useState } from "react";
import { Link, NavLink, useLocation } from "react-router";
import { useLogout } from "../lib/auth";
import { gateHome } from "../lib/main-gate";
import { type ThemeChoice, useTheme } from "../lib/theme";
import { Avatar } from "./Avatar";
import { Bell } from "./Bell";
import { ArrowIcon, MenuIcon, MoonIcon, SunIcon } from "./icons";
import { Popover } from "./Popover";
import { popup } from "./styles";

const FIT_IN_ONE_ROW = 6;

// One row on a computer, or two for someone with many pages. On a phone the page links are always
// on a second row, which slides sideways if there are more than fit.
export function TopBar({ user }: { user: CurrentUser | null | undefined }) {
  const links = user ? linksFor(user) : [];
  const oneRow = links.length <= FIT_IN_ONE_ROW;
  return (
    // Keeps room for a scroll bar, as <main> does, so the two always line up.
    <header className="shrink-0 overflow-hidden border-b border-line bg-surface [scrollbar-gutter:stable_both-edges]">
      <div className={`mx-auto flex max-w-4xl flex-wrap items-center gap-x-8 px-4 ${oneRow ? "md:flex-nowrap" : ""}`}>
        <Link to="/" className="flex h-14 shrink-0 items-center text-lg font-bold">
          Campus Fest
        </Link>
        {user && <Navigation links={links} oneRow={oneRow} />}
        {user && (
          <div className="ml-auto flex h-14 shrink-0 items-center gap-2">
            <Bell key={user.id} />
            <AccountMenu user={user} />
          </div>
        )}
      </div>
    </header>
  );
}

function linksFor(user: CurrentUser) {
  const isStall = isStallOnly(user.permissions);
  const isGate = isGateOnly(user.permissions);
  const seesFest = !isStall && !isGate;
  return [
    // For a stall and for security, "/" is the page of their one job, so that link comes below
    { to: "/", label: user.permissions.canViewDashboard ? "Dashboard" : "Home", show: seesFest },
    { to: "/venues", label: "Venues", show: seesFest },
    { to: "/events", label: "Events", show: seesFest },
    {
      to: "/bookings",
      label: "Bookings",
      show: user.permissions.canRequestRooms || user.permissions.canApproveBookings,
    },
    { to: "/guests", label: "Guests", show: user.permissions.canManageUsers },
    { to: gateHome(user), section: "/main-gate", label: "Main gate", show: user.permissions.canCheckInGuests || user.permissions.canSeeGateHistory },
    { to: "/gate-pass", label: "Gate pass", show: isAttendee(user.role) },
    { to: "/wallet", label: "Wallet", show: user.permissions.canUseWallet },
    { to: isStall ? "/" : "/payments", section: "/payments", label: "Payments", show: user.permissions.canRedeemCoupons },
    { to: "/earnings", label: "Earnings", show: user.permissions.canRedeemCoupons },
    { to: "/roles", label: "Roles", show: user.permissions.canManageUsers },
    { to: "/members", label: "Members", show: user.permissions.canManageUsers },
    { to: "/log", label: "Log", show: user.permissions.canManageUsers },
  ].filter(({ show }) => show);
}

function Navigation({ links, oneRow }: { links: { to: string; section?: string; label: string }[]; oneRow: boolean }) {
  const { pathname } = useLocation();
  return (
    <nav
      aria-label="Main"
      className={`order-last flex min-w-0 basis-full gap-5 overflow-x-auto text-sm font-medium [scrollbar-width:none] ${
        oneRow ? "md:order-none md:basis-auto" : ""
      }`}
    >
      {links.map(({ to, section, label }) => (
        <NavLink
          key={to}
          to={to}
          className={({ isActive }) =>
            `flex h-10 shrink-0 items-center border-b-2 -outline-offset-2 ${oneRow ? "md:h-14" : ""} ${
              isActive || (section && pathname.startsWith(section)) ? "border-brand-ink text-brand-ink" : "border-transparent text-ink-soft hover:text-ink"
            }`
          }
        >
          {label}
        </NavLink>
      ))}
    </nav>
  );
}

function AccountMenu({ user }: { user: CurrentUser }) {
  const logout = useLogout();
  return (
    <Popover
      label={`Your account, ${user.displayName}`}
      trigger={
        <>
          <Avatar displayName={user.displayName} pictureUrl={user.pictureUrl} />
          <span className="hidden max-w-40 truncate text-sm font-medium md:block">{user.displayName}</span>
          <span className="hidden text-ink-faint md:block">
            <ArrowIcon direction="down" />
          </span>
        </>
      }
      triggerClass="flex items-center gap-2 rounded-full hover:bg-subtle md:pr-3"
      // The top bar cuts off anything that hangs out of it, except a "fixed" panel. With no exact
      // place given, that opens where it stands: at the right end of this wrapper.
      wrapperClass="flex flex-col items-end"
      width="w-64"
      position="fixed mt-11"
      // The theme list opens to the right and needs 164px. Where the window has less room than
      // that beside the page, move the menu left by what is missing.
      panelClass="md:mr-[max(0px,164px-max(0px,(100vw-56rem)/2))]"
    >
      {(close) => (
        <>
          {/* The picture is in the bar just above, so it is not repeated here */}
          <div className="px-0.5">
            <p className="flex items-center justify-between gap-3">
              <span className="truncate font-medium">{user.displayName}</span>
              <span className="max-w-24 shrink-0 truncate rounded-full bg-brand-tint px-2 py-0.5 text-xs font-semibold text-brand-ink">
                {user.role}
              </span>
            </p>
            <p className="mt-1 text-xs wrap-anywhere text-ink-soft">{user.email}</p>
          </div>
          <div className="-mx-3 mt-3 -mb-3 border-t border-line p-1.5">
            <Link to="/profile" onClick={close} className={menuItem}>
              <MenuIcon name="person" />
              Profile
            </Link>
            <ThemeMenu />
            <button
              type="button"
              onClick={() => logout.mutate()}
              disabled={logout.isPending}
              className={`${menuRow} hover:bg-danger-tint hover:text-danger-ink hover:[&>svg]:text-danger-ink disabled:opacity-50`}
            >
              <MenuIcon name="leave" />
              {logout.isPending ? "Logging out…" : "Log out"}
            </button>
            {logout.isError && (
              <p role="alert" className="px-2 py-1 text-danger-ink">
                Could not log out. Please try again.
              </p>
            )}
          </div>
        </>
      )}
    </Popover>
  );
}

// Shared by the menu and the theme list. Icons and words line up on the left, arrows and ticks
// on the right.
// Icons are quieter than the words until the row is pointed at.
const menuRow =
  "flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left [&>svg]:shrink-0 [&>svg]:text-ink-faint";
const menuItem = `${menuRow} hover:bg-subtle hover:[&>svg]:text-ink`;

const themeChoices: { value: ThemeChoice; label: string; icon: ReactNode }[] = [
  { value: "light", label: "Light", icon: <SunIcon /> },
  { value: "dark", label: "Dark", icon: <MoonIcon /> },
  { value: "system", label: "System", icon: <MenuIcon name="screen" /> },
];

// Opens its list beside the menu while the mouse is over it. Clicking pins the list open until the
// next click, which is also how touch and keyboard open it. A phone has no room at the side, so there the list opens underneath.
function ThemeMenu() {
  const [hovered, setHovered] = useState(false);
  const [pinned, setPinned] = useState(false);
  const open = hovered || pinned;
  const { choice, setChoice } = useTheme();
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const closing = useRef<number>(undefined);

  function enter(event: PointerEvent) {
    if (event.pointerType !== "mouse") return;
    clearTimeout(closing.current);
    setHovered(true);
  }

  function leave(event: PointerEvent) {
    if (event.pointerType !== "mouse") return;
    // Wait a moment, so cutting a corner on the way to the list does not close it.
    closing.current = window.setTimeout(() => {
      // Keep the keyboard's place in the menu if it was inside the list.
      if (!pinned && list.current?.contains(document.activeElement)) button.current?.focus();
      setHovered(false);
    }, 200);
  }

  function click() {
    setPinned(!pinned);
    if (pinned) setHovered(false); // close it even though the mouse is still here
  }

  return (
    <div className="md:relative" onPointerEnter={enter} onPointerLeave={leave}>
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        onClick={click}
        className={`${menuItem} ${open ? "bg-subtle" : ""}`}
      >
        <MenuIcon name="palette" />
        Theme
        <span className={`ml-auto text-ink-faint transition-transform ${open ? "max-md:rotate-90" : ""}`}>
          <ArrowIcon direction="right" />
        </span>
      </button>
      {open && (
        <div
          ref={list}
          role="radiogroup"
          aria-label="Theme"
          className={`${popup} my-1 p-1.5 md:absolute md:-top-[7px] md:left-full md:my-0 md:ml-3 md:w-40`}
        >
          {themeChoices.map(({ value, label, icon }) => (
            <label
              key={value}
              className={`${choice === value ? menuRow : menuItem} cursor-pointer has-focus-visible:outline-2 has-focus-visible:outline-brand-ink ${
                choice === value ? "bg-brand-tint text-brand-ink [&>svg]:text-brand-ink" : ""
              }`}
            >
              <input
                type="radio"
                name="theme"
                checked={choice === value}
                onChange={() => setChoice(value)}
                className="sr-only"
              />
              {icon}
              {label}
              {choice === value && (
                <span className="ml-auto">
                  <MenuIcon name="tick" />
                </span>
              )}
            </label>
          ))}
        </div>
      )}
    </div>
  );
}
