import type { CurrentUser } from "@fest/shared";
import { Link, useLocation } from "react-router";
import { isOpen, sectionsFor } from "../lib/sections";
import { AccountMenu } from "./AccountMenu";
import { Bell } from "./Bell";
import { MenuIcon } from "./icons";
import { sidebarRow } from "./styles";

// The menu on a computer. It stands at the side, because the lists need the height more than the
// width. On a small laptop it is narrower, with the words below the icons.
export function Sidebar({ user }: { user: CurrentUser }) {
  const { pathname } = useLocation();
  return (
    <aside className="flex w-20 shrink-0 flex-col border-r border-line bg-surface p-2 max-lg:hidden xl:w-52 xl:p-3">
      <Link to="/" className="mb-3 shrink-0 py-2 text-center text-lg leading-tight font-bold max-xl:text-sm xl:px-2.5 xl:text-left">
        Campus Fest
      </Link>
      <nav aria-label="Main" className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto">
        {sectionsFor(user).map((section) => {
          const active = isOpen(section, pathname);
          return (
            <Link
              key={section.label}
              to={section.tabs[0]?.to ?? "/"}
              aria-current={active ? "page" : undefined}
              className={`${sidebarRow} ${active ? "bg-brand-tint text-brand-ink" : "text-ink-soft hover:bg-subtle hover:text-ink"}`}
            >
              <MenuIcon name={section.icon} />
              {section.label}
            </Link>
          );
        })}
      </nav>
      <div className="mt-2 shrink-0 space-y-1 border-t border-line pt-2">
        <Bell key={user.id} inSidebar />
        <AccountMenu user={user} inSidebar />
      </div>
    </aside>
  );
}
