import { type CurrentUser, LINES_PER_PAGE } from "@fest/shared";
import { Navigate, useParams } from "react-router";
import { Pager } from "../../components/Pager";
import { fittedPage, mainButton, pageTitle, panel, panelScroll } from "../../components/styles";
import { LinkTabs, SectionTabs } from "../../components/Tabs";
import { usePages } from "../../components/usePages";
import { useGateHistory } from "../../lib/main-gate";
import { formatDay, formatTime } from "../../lib/time";
import { Badge } from "../bookings/Badge";
import { WhereTo } from "./WhereTo";

const lists = [
  { list: "guests", to: "/main-gate/history", label: "Guests", end: true, empty: "No guest has arrived yet." },
  { list: "attendees", to: "/main-gate/history/attendees", label: "Attendees", end: true, empty: "No attendee has been scanned yet." },
] as const;

// Everyone who was scanned at the main gate.
export function GateHistoryPage({ user }: { user: CurrentUser }) {
  const { tab = "guests" } = useParams();
  const open = lists.find(({ list }) => list === tab);
  if (!open) return <Navigate to="/main-gate/history" replace />;
  return (
    <section data-own-scroll className={fittedPage}>
      <div className={pageTitle}>
        <h1 className="text-xl font-bold">Main gate</h1>
      </div>
      <SectionTabs user={user} of="main-gate" />
      <div className={`${panel} md:flex md:flex-1`}>
        <LinkTabs inPanel label="Who was scanned" tabs={[...lists]} />
        {/* The key starts each list on its first page */}
        <History key={open.list} {...open} />
      </div>
    </section>
  );
}

function History({ list, empty }: (typeof lists)[number]) {
  const { page, openPage, top, rows } = usePages();
  const { data, isError, refetch } = useGateHistory(list, page);
  if (!data) {
    return isError ? (
      <div role="alert" className="p-4">
        <p>Could not load the history.</p>
        <button type="button" onClick={() => refetch()} className={`${mainButton} mt-3`}>
          Try again
        </button>
      </div>
    ) : (
      <p role="status" className="p-4">
        Loading…
      </p>
    );
  }
  return (
    <>
      <div ref={top} className="scroll-mt-4" />
      <div ref={rows} className={panelScroll}>
        {data.total === 0 && <p className="p-4 text-ink-soft">{empty}</p>}
        <ul className="divide-y divide-line">
          {data.lines.map(({ id, name, direction, at, guest, by }) => (
            <li key={id} className="flex items-start justify-between gap-4 px-4 py-3 text-sm">
              <div className="min-w-0">
                <p className="text-base font-medium wrap-break-word">{name}</p>
                {guest && <WhereTo guest={guest} />}
                {by && <p className="text-xs text-ink-soft wrap-break-word">Scanned by {by}</p>}
              </div>
              <div className="shrink-0 text-right text-ink-soft tabular-nums">
                {/* Guests are only ever scanned in */}
                {list === "attendees" && <Badge look={direction === "in" ? "good" : "quiet"} label={direction === "in" ? "In" : "Out"} />}
                <p className="mt-0.5">{formatTime(at)}</p>
                <p className="text-xs">{formatDay(at)}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
      {data.pages > 1 && (
        <div className="flex shrink-0 justify-end border-t border-line px-3 py-1.5 text-sm">
          <Pager page={data.page} pages={data.pages} total={data.total} perPage={LINES_PER_PAGE} onPage={openPage} />
        </div>
      )}
    </>
  );
}
