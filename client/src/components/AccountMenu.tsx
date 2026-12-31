import type { CurrentUser } from "@fest/shared";
import { type PointerEvent, type ReactNode, useRef, useState } from "react";
import { Link } from "react-router";
import { useLogout } from "../lib/auth";
import { type ThemeChoice, useTheme } from "../lib/theme";
import { Avatar } from "./Avatar";
import { ArrowIcon, MenuIcon, MoonIcon, SunIcon } from "./icons";
import { Popover } from "./Popover";
import { besideSidebar, popup, sidebarRow } from "./styles";

// In the bar at the top, or at the bottom of the sidebar, where the menu opens beside it.
export function AccountMenu({ user, inSidebar = false }: { user: CurrentUser; inSidebar?: boolean }) {
  const logout = useLogout();
  return (
    <Popover
      label={`Your account, ${user.displayName}`}
      trigger={
        <>
          <Avatar displayName={user.displayName} pictureUrl={user.pictureUrl} />
          <span className={`hidden min-w-0 truncate text-sm font-medium ${inSidebar ? "xl:block" : "max-w-40 md:block"}`}>{user.displayName}</span>
          {!inSidebar && (
            <span className="hidden text-ink-faint md:block">
              <ArrowIcon direction="down" />
            </span>
          )}
        </>
      }
      triggerClass={inSidebar ? `${sidebarRow} hover:bg-subtle max-xl:py-1 xl:px-1.5` : "flex items-center gap-2 rounded-full hover:bg-subtle md:pr-3"}
      // The top bar cuts off anything that hangs out of it, except a "fixed" panel. With no exact
      // place given, that opens where it stands: at the right end of this wrapper.
      wrapperClass={inSidebar ? "" : "flex flex-col items-end"}
      width="w-64"
      position={inSidebar ? besideSidebar : "fixed mt-11"}
      // The theme list opens to the right and needs 164px
      panelClass={inSidebar ? "" : "md:mr-41"}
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
              {logout.isPending ? "Signing out…" : "Sign out"}
            </button>
            {logout.isError && (
              <p role="alert" className="px-2 py-1 text-danger-ink">
                Could not sign out. Please try again.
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
// next click, which is also how touch and keyboard open it. A phone has no room at the side, so there
// the list opens underneath. In the sidebar it grows upwards, because the menu is at the bottom.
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
          className={`${popup} my-1 p-1.5 md:absolute md:left-full md:max-lg:-top-[7px] lg:-bottom-[7px] md:my-0 md:ml-3 md:w-40`}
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
