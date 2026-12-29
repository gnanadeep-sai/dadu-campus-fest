import type { ReactNode } from "react";
import { Link } from "react-router";

type BoxProps = { title: string; note?: string; link?: { to: string; label: string } | false; empty: string | false; children: ReactNode };

// A titled list, on the dashboard and on the home pages.
export function Box({ title, note, link, empty, children }: BoxProps) {
  return (
    <section className="min-w-0 rounded-xl border border-line-strong bg-surface p-4 text-sm">
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <h2 className="text-base font-semibold">{title}</h2>
        {note && <span className="text-right text-xs text-ink-soft">{note}</span>}
        {link && (
          <Link to={link.to} className="shrink-0 font-medium text-brand-ink hover:underline">
            {link.label}
          </Link>
        )}
      </div>
      {empty ? <p className="text-ink-soft">{empty}</p> : <ul>{children}</ul>}
    </section>
  );
}

// "share" (0 to 1) draws a bar. The value is always written out too, so the bar is only decoration.
export function Row({ name, to, details, value, share }: { name: string; to?: string; details?: ReactNode; value?: ReactNode; share?: number }) {
  return (
    <li className="py-1.5">
      <div className="flex items-baseline justify-between gap-3">
        <span className="min-w-0 truncate font-medium" title={name}>
          {to ? (
            <Link to={to} className="hover:underline">
              {name}
            </Link>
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
