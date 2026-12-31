import type { CurrentUser } from "@fest/shared";
import { Link } from "react-router";
import { AccountMenu } from "./AccountMenu";
import { Bell } from "./Bell";

// For phones and tablets, and for people who are not signed in. Others have the sidebar on a computer.
export function TopBar({ user }: { user: CurrentUser | null | undefined }) {
  return (
    <header className={`shrink-0 border-b border-line bg-surface ${user ? "lg:hidden" : ""}`}>
      <div className="mx-auto flex max-w-324 items-center px-4">
        <Link to="/" className="flex h-14 shrink-0 items-center text-lg font-bold">
          Campus Fest
        </Link>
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
