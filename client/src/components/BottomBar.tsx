import type { CurrentUser } from "@fest/shared";
import { Link, useLocation } from "react-router";
import { isOpen, type Section, sectionsFor } from "../lib/sections";
import { MenuIcon } from "./icons";
import { Popover } from "./Popover";

const MOST = 5; // that fit beside each other. With more sections, the last place opens the others
// The icons start at the same height, also when a name needs two lines.
const look = (active: boolean) => `flex h-14 w-full flex-col items-center gap-0.5 pt-2 text-center text-xs leading-[1.1] font-medium max-[22rem]:text-[0.6875rem] ${active ? "text-brand-ink" : "text-ink-soft"}`;

// Scanning needs the whole screen, and a wrong press there costs a queue its time.
const isScanning = (pathname: string) => /^\/(main-gate\/(in|out)|check-in\/.+)$/.test(pathname);

// The menu on a phone or tablet, where the thumb is. On a computer it is in the sidebar.
export function BottomBar({ user }: { user: CurrentUser }) {
  const { pathname } = useLocation();
  const sections = sectionsFor(user);
  if (sections.length < 2 || isScanning(pathname)) return null;
  const shown = sections.length > MOST ? sections.slice(0, MOST - 1) : sections;
  const others = sections.slice(shown.length);
  return (
    <nav aria-label="Main" className="flex shrink-0 border-t border-line bg-surface lg:hidden">
      {shown.map((section) => (
        <SectionLink key={section.label} section={section} active={isOpen(section, pathname)} className={look(isOpen(section, pathname))} />
      ))}
      {others.length > 0 && (
        <Popover
          label="More pages"
          trigger={
            <>
              <MenuIcon name="more" />
              More
            </>
          }
          triggerClass={look(others.some((section) => isOpen(section, pathname)))}
          wrapperClass="flex-1"
          position="fixed bottom-16"
          panelClass="right-2"
          width="w-48"
        >
          {(close) => (
            <div className="-m-1.5" onClick={close}>
              {others.map((section) => (
                <SectionLink
                  key={section.label}
                  section={section}
                  active={isOpen(section, pathname)}
                  className={`flex items-center gap-3 rounded-md px-3 py-2.5 text-base font-medium ${isOpen(section, pathname) ? "bg-brand-tint text-brand-ink" : "hover:bg-subtle"}`}
                />
              ))}
            </div>
          )}
        </Popover>
      )}
    </nav>
  );
}

function SectionLink({ section: { tabs, icon, label }, active, className }: { section: Section; active: boolean; className: string }) {
  return (
    <Link to={tabs[0]?.to ?? "/"} aria-current={active ? "page" : undefined} className={`flex-1 ${className}`}>
      <MenuIcon name={icon} />
      {label}
    </Link>
  );
}
