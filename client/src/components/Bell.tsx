import type { Update } from "@fest/shared";
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { formatMoment } from "../lib/time";
import { useMarkSeen, useUpdates } from "../lib/updates";
import { BellIcon } from "./icons";
import { Popover } from "./Popover";
import { besideSidebar, sidebarRow } from "./styles";

// What happened to this person while they were away. The number counts what they have not seen.
export function Bell({ inSidebar = false }: { inSidebar?: boolean }) {
  const { data, isError } = useUpdates();
  const fresh = data?.updates.filter(({ id }) => id > data.seen).length ?? 0;
  return (
    <Popover
      label={fresh > 0 ? `Updates, ${fresh} new` : "Updates"}
      trigger={
        <>
          <BellIcon />
          {inSidebar && "Updates"}
          {fresh > 0 && (
            <span
              aria-hidden="true"
              className={`min-w-4.5 rounded-full bg-brand px-1 text-center text-xs leading-4.5 font-semibold text-white ${inSidebar ? "ml-auto max-xl:absolute max-xl:top-0.5 max-xl:right-2" : "absolute top-0.5 right-0"}`}
            >
              {fresh > 9 ? "9+" : fresh}
            </span>
          )}
        </>
      }
      triggerClass={`relative text-ink-soft hover:bg-subtle hover:text-ink ${inSidebar ? `${sidebarRow} [&>svg]:size-4.5` : "flex size-10 items-center justify-center rounded-full"}`}
      // On a phone it takes the whole width.
      wrapperClass={inSidebar ? "" : "flex flex-col items-end"}
      width="md:w-88"
      position={inSidebar ? besideSidebar : "fixed mt-12"}
      panelClass={inSidebar ? "" : "max-md:inset-x-4"}
    >
      {(close) => (
        <>
          <h2 className="px-0.5 text-base font-semibold">Updates</h2>
          {data ? <List updates={data.updates} seen={data.seen} onOpen={close} /> : <p className="mt-2 px-0.5 text-ink-soft">{isError ? "Could not load your updates." : "Loading…"}</p>}
        </>
      )}
    </Popover>
  );
}

function List({ updates, seen, onOpen }: { updates: Update[]; seen: number; onOpen: () => void }) {
  // As it was when the list opened, so the dots stay while it is being read.
  const [seenBefore] = useState(seen);
  const { mutate: markSeen } = useMarkSeen();
  const newest = updates[0]?.id ?? 0;
  useEffect(() => {
    if (newest > seen) markSeen(newest);
  }, [newest, seen, markSeen]);

  if (updates.length === 0) return <p className="mt-2 px-0.5 text-ink-soft">Nothing yet. News about your passes, rooms and payments appears here.</p>;
  return (
    <ul className="-mx-3 mt-2 -mb-3 max-h-[min(28rem,70dvh)] divide-y divide-line overflow-y-auto border-t border-line">
      {updates.map(({ id, at, title, text, to }) => {
        const content = (
          <>
            <span className="flex items-start gap-2">
              <span className="min-w-0 flex-1 font-medium wrap-break-word">{title}</span>
              {id > seenBefore && <span role="img" aria-label="New" className="mt-1.5 size-2 shrink-0 rounded-full bg-brand" />}
            </span>
            {text && <span className="block wrap-break-word text-ink-soft">{text}</span>}
            <span className="block text-xs text-ink-faint">
              {formatMoment(at)}
            </span>
          </>
        );
        return (
          <li key={id}>
            {to ? (
              <Link to={to} onClick={onOpen} className="block px-4 py-2.5 -outline-offset-2 hover:bg-subtle">
                {content}
              </Link>
            ) : (
              <div className="px-4 py-2.5">{content}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
