import type { ReactNode } from "react";
import { Link } from "react-router";
import { MenuIcon, type menuIcons } from "./icons";
import { rowOpener } from "./styles";

type BoxProps = { title: string; icon: keyof typeof menuIcons; note?: string; link?: { to: string; label: string } | false; empty: ReactNode | false; className?: string; children: ReactNode };

// A titled list, on the dashboard and on the home pages.
export function Box({ title, icon, note, link, empty, className = "", children }: BoxProps) {
  return (
    <section className={`min-w-0 rounded-xl border border-line-strong bg-surface p-4 text-sm ${className}`}>
      <div className="mb-2 flex items-center justify-between gap-3">
        <h2 className="flex min-w-0 items-center gap-2 text-base font-semibold">
          <span className="text-brand-ink">
            <MenuIcon name={icon} />
          </span>
          {title}
        </h2>
        {note && <span className="text-right text-xs text-ink-soft">{note}</span>}
        {link && (
          <Link to={link.to} className="-my-1.5 shrink-0 py-1.5 font-medium text-brand-ink hover:underline">
            {link.label}
          </Link>
        )}
      </div>
      {empty ? <div className="text-ink-soft">{empty}</div> : <ul>{children}</ul>}
    </section>
  );
}

interface RowProps {
  name: string;
  // Pressing anywhere on the row opens an address or a popup. Links and buttons inside "details"
  // and "value" need "relative", to stay on top.
  to?: string;
  onOpen?: () => void;
  details?: ReactNode;
  value?: ReactNode;
  share?: number; // 0 to 1, draws a bar. The value is written out too, so the bar is only decoration
}

export function Row({ name, to, onOpen, details, value, share }: RowProps) {
  const opens = to !== undefined || onOpen !== undefined;
  return (
    <li className={`relative -mx-2 rounded-md px-2 py-1.5 ${opens ? "hover:bg-subtle" : ""}`}>
      <div className="flex items-baseline justify-between gap-3">
        <span className="min-w-0 truncate font-medium" title={name}>
          {to !== undefined ? (
            <Link to={to} className={rowOpener}>
              {name}
            </Link>
          ) : onOpen ? (
            <button type="button" aria-haspopup="dialog" onClick={onOpen} className={rowOpener}>
              {name}
            </button>
          ) : (
            name
          )}
        </span>
        <span className="shrink-0 text-ink-soft tabular-nums">{value}</span>
      </div>
      {details && (
        <p className="truncate text-xs text-ink-soft" title={typeof details === "string" ? details : undefined}>
          {details}
        </p>
      )}
      {share !== undefined && (
        <div aria-hidden className="mt-1.5 h-2 overflow-hidden rounded-full bg-brand-tint">
          <div className="h-full rounded-full bg-tick transition-[width] motion-reduce:transition-none" style={{ width: `${share * 100}%` }} />
        </div>
      )}
    </li>
  );
}

export const OnNow = ({ startsAt }: { startsAt: string }) =>
  Date.parse(startsAt) <= Date.now() && <span className="font-medium text-brand-ink">On now</span>;
