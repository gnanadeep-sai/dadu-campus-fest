import { type ActivityLine, activityLabels, formatRupees, LIMITS, LINES_PER_PAGE, type Named } from "@fest/shared";
import { useEffect, useRef, useState } from "react";
import { ArrowIcon } from "../../components/icons";
import { Pager } from "../../components/Pager";
import { fittedPage, mainButton, pageTitle, panel, panelScroll, toolbarButton, toolbarSearch } from "../../components/styles";
import { type FilterChanges, useActivity, useActivityFilter, useSettled } from "../../lib/activity";
import { formatDay, formatTime } from "../../lib/time";
import { ActionFilter } from "./ActionFilter";
import { ActivityLineItem } from "./ActivityLineItem";
import { MoreFilters } from "./MoreFilters";

const parts = { any: "Person", actor: "Done by", person: "Happened to" };
const moment = (iso: string) => `${formatDay(iso)}, ${formatTime(iso)}`;

// Everything anyone did. Only for admins.
export function ActivityPage() {
  const { filter, query, change, openPage, clear } = useActivityFilter();
  const [showMore, setShowMore] = useState(false);
  const { data, isError, refetch, isPlaceholderData } = useActivity(query, filter.page === 1);
  const rows = useRef<HTMLDivElement>(null);
  const names = useNames(data?.lines ?? [], filter);

  function show(changes: FilterChanges) {
    change(changes);
    rows.current?.scrollTo(0, 0);
  }

  const chips: { text: string; without: FilterChanges }[] = [
    ...filter.actions.map((action) => ({ text: activityLabels[action], without: { actions: filter.actions.filter((one) => one !== action).join(",") } })),
    ...(filter.person ? [{ text: `${parts[filter.part]}: ${names.person?.name}`, without: { person: undefined, part: undefined } }] : []),
    ...(filter.event ? [{ text: `Event: ${names.event?.name}`, without: { event: undefined } }] : []),
    ...(filter.venue ? [{ text: `Venue: ${names.venue?.name}`, without: { venue: undefined } }] : []),
    ...(filter.role ? [{ text: `Role: ${filter.role}`, without: { role: undefined } }] : []),
    ...(filter.outcome ? [{ text: filter.outcome === "done" ? "Done" : "Refused", without: { outcome: undefined } }] : []),
    ...(filter.from ? [{ text: `From ${moment(filter.from)}`, without: { from: undefined } }] : []),
    ...(filter.until ? [{ text: `Until ${moment(filter.until)}`, without: { until: undefined } }] : []),
    ...(filter.least !== undefined ? [{ text: `At least ${formatRupees(filter.least)}`, without: { least: undefined } }] : []),
    ...(filter.most !== undefined ? [{ text: `At most ${formatRupees(filter.most)}`, without: { most: undefined } }] : []),
  ];

  return (
    <section data-own-scroll data-wide className={fittedPage}>
      <div className={pageTitle}>
        <h1 className="text-xl font-bold">Activity log</h1>
      </div>
      <div className={`${panel} md:flex md:flex-1`}>
        <div className="flex shrink-0 flex-wrap gap-2 border-b border-line p-3 text-sm sm:flex-nowrap">
          <SearchBox value={filter.search} onChange={(search) => show({ search })} />
          <ActionFilter chosen={filter.actions} onChange={(actions) => show({ actions: actions.join(",") })} />
          <button type="button" aria-expanded={showMore} onClick={() => setShowMore(!showMore)} className={`${toolbarButton} flex items-center gap-2`}>
            More filters
            <span className={showMore ? "rotate-180" : ""}>
              <ArrowIcon direction="down" />
            </span>
          </button>
        </div>
        {showMore && <MoreFilters filter={filter} names={names} onChange={show} />}
        {chips.length > 0 && (
          <ul aria-label="Filters in use" className="flex shrink-0 flex-wrap items-center gap-2 border-b border-line px-3 py-2 text-sm">
            {chips.map(({ text, without }) => (
              <li key={text} className="max-w-full">
                <button type="button" aria-label={`Remove filter ${text}`} onClick={() => show(without)} className="flex max-w-full items-center gap-1.5 rounded-full bg-brand-tint px-2.5 py-0.5 font-medium text-brand-ink">
                  <span className="truncate">{text}</span>
                  <span aria-hidden="true">×</span>
                </button>
              </li>
            ))}
            <li>
              <button type="button" onClick={clear} className="font-medium text-ink-soft hover:underline">
                Clear all
              </button>
            </li>
          </ul>
        )}
        {data ? (
          <>
            <div ref={rows} aria-busy={isPlaceholderData} className={`${panelScroll} ${isPlaceholderData ? "opacity-60" : ""}`}>
              {data.total === 0 && <p className="p-4 text-ink-soft">{query ? "Nothing matches these filters." : "Nothing has happened yet."}</p>}
              <ul className="divide-y divide-line">
                {data.lines.map((line) => (
                  <ActivityLineItem key={line.id} line={line} onFilter={show} />
                ))}
              </ul>
            </div>
            {data.total > 0 && (
              <div className="flex shrink-0 items-center justify-between border-t border-line px-3 py-1.5 text-sm">
                <span className="text-ink-soft">{isError ? "Could not refresh" : filter.page === 1 && "Live"}</span>
                <Pager
                  page={data.page}
                  pages={data.pages}
                  total={data.total}
                  perPage={LINES_PER_PAGE}
                  onPage={(page) => {
                    openPage(page);
                    rows.current?.scrollTo(0, 0);
                  }}
                />
              </div>
            )}
          </>
        ) : isError ? (
          <div role="alert" className="p-4">
            <p>Could not load the log.</p>
            <button type="button" onClick={() => refetch()} className={`${mainButton} mt-3`}>
              Try again
            </button>
          </div>
        ) : (
          <p role="status" className="p-4">
            Loading…
          </p>
        )}
      </div>
    </section>
  );
}

function SearchBox({ value, onChange }: { value: string; onChange: (search: string) => void }) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]); // cleared from outside, or the back button
  const settled = useSettled(text);
  useEffect(() => {
    if (settled === text && settled.trim() !== value) onChange(settled.trim());
  }, [settled]); // only when the typing stops
  return (
    <input
      type="search"
      aria-label="Search the log"
      placeholder="Search names, events, reasons…"
      value={text}
      maxLength={LIMITS.search}
      onChange={(event) => setText(event.target.value)}
      className={toolbarSearch}
    />
  );
}

// The address holds only ids. Their names are in the lines, and are remembered from there, because
// adding one more filter can leave no lines at all.
function useNames(lines: ActivityLine[], { person, event, venue }: { person?: string | undefined; event?: string | undefined; venue?: string | undefined }) {
  const known = useRef(new Map<string, string>());
  for (const line of lines) for (const one of [line.actor, line.person, line.event, line.venue]) if (one && !known.current.has(one.id)) known.current.set(one.id, one.name);
  const named = (id: string | undefined, unknown: string): Named | undefined => (id ? { id, name: known.current.get(id) ?? unknown } : undefined);
  return { person: named(person, "one person"), event: named(event, "one event"), venue: named(venue, "one venue") };
}
