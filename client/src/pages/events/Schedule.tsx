import { formatRupees, LIMITS, type ScheduleItem } from "@fest/shared";
import { type ReactNode, useState } from "react";
import { Link, useSearchParams } from "react-router";
import type { TickAt } from "../../components/FromTick";
import { Loading } from "../../components/Loading";
import { BigTime } from "../../components/Poster";
import { mainButton, panelScroll, plainButton, rowOpener, rowTexts, toolbarButton, toolbarSearch } from "../../components/styles";
import { useSchedule } from "../../lib/events";
import { formatDay, formatTime } from "../../lib/time";
import { Badge } from "../bookings/Badge";
import { DetailsDialog } from "./DetailsDialog";
import { GetPassesDialog, mostPasses } from "./GetPassesDialog";
import { PassDialog } from "./PassDialog";
import { noPasses, passNote, passWords } from "./passTexts";

const NO_DAY = "Not decided yet"; // events without a room
const dayOf = ({ startsAt }: ScheduleItem) => (startsAt ? formatDay(startsAt) : NO_DAY);
const isOnNow = ({ startsAt }: ScheduleItem) => startsAt !== null && Date.parse(startsAt) <= Date.now();

const filters = [
  { id: "free", label: "Free", fits: (event: ScheduleItem) => event.visibility === "public" && event.pricePaise === 0 },
  { id: "passes", label: "Passes left", fits: (event: ScheduleItem) => event.visibility === "public" && noPasses(event) === null },
] as const;

// Every event that is not over. The details of one can be opened from elsewhere with
// /events?event=<id>, so an event always opens the same way.
export function Schedule({ canGetPasses }: { canGetPasses: boolean }) {
  const { data, isError, refetch } = useSchedule();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState("");
  const [day, setDay] = useState<string | null>(null);
  const [chosen, setChosen] = useState<string[]>([]);
  const [getting, setGetting] = useState<string | null>(null);
  const [shown, setShown] = useState<{ eventId: string; first?: string; tickAt?: TickAt } | null>(null);
  const [opened, setOpened] = useState(params.get("event"));

  if (!data) {
    return <Loading what="the events" failed={isError} onRetry={refetch} inPanel />;
  }
  if (data.length === 0) return <p className="p-4 text-ink-soft">No events have been announced yet.</p>;

  function closeDetails() {
    setOpened(null);
    if (params.has("event")) setParams({}, { replace: true });
  }

  const words = search.trim().toLowerCase();
  const found = data.filter(
    (event) =>
      [event.name, event.organiser, event.venue ?? ""].some((text) => text.toLowerCase().includes(words)) &&
      filters.every(({ id, fits }) => !chosen.includes(id) || fits(event)),
  );
  // The list arrives in order of time, so each day is one group. What is on now comes before all
  // of them, and events without a room are last.
  const groups = new Map<string, ScheduleItem[]>();
  for (const event of found.filter((one) => day === null || dayOf(one) === day)) {
    const group = isOnNow(event) ? "On now" : dayOf(event);
    groups.set(group, [...(groups.get(group) ?? []), event]);
  }
  const listed = [...groups.values()].flat();
  const days = [...new Set(data.map(dayOf))];
  const wanted = data.find(({ id }) => id === getting);

  // What someone can do: open the passes they have, and get more while the limits allow it.
  function passButtons(event: ScheduleItem, look: { show: string; get: string }, before?: () => void) {
    const { id, name, myPasses } = event;
    const { more, show } = passWords(event);
    return (
      <>
        {canGetPasses && mostPasses(event) > 0 && (
          <button
            type="button"
            aria-label={`${more} for ${name}`}
            onClick={() => {
              before?.();
              setGetting(id);
            }}
            className={look.get}
          >
            {more}
          </button>
        )}
        {myPasses > 0 && (
          <button
            type="button"
            aria-label={`${show} for ${name}`}
            onClick={() => {
              before?.();
              setShown({ eventId: id });
            }}
            className={look.show}
          >
            {show}
          </button>
        )}
      </>
    );
  }

  return (
    <>
      <div className="sticky top-0 z-10 shrink-0 space-y-2 rounded-t-xl border-b border-line-strong bg-surface p-3 text-sm md:static 2xl:flex 2xl:gap-3 2xl:space-y-0">
        <input
          type="search"
          aria-label="Search events, clubs and rooms"
          placeholder="Search events, clubs, rooms"
          value={search}
          maxLength={LIMITS.search}
          onChange={(event) => setSearch(event.target.value)}
          className={`${toolbarSearch} 2xl:min-w-56`}
        />
        <div role="group" aria-label="Filters" className="flex gap-1.5 overflow-x-auto [scrollbar-width:none] 2xl:max-w-3/4 2xl:shrink-0">
          {filters.map(({ id, label }) => (
            <Choice key={id} label={label} on={chosen.includes(id)} onPress={() => setChosen(chosen.includes(id) ? chosen.filter((one) => one !== id) : [...chosen, id])} />
          ))}
          <span className="mx-1 w-px shrink-0 bg-line-strong" />
          <Choice label="All days" on={day === null} onPress={() => setDay(null)} />
          {days.map((one) => (
            <Choice key={one} label={one} on={day === one} onPress={() => setDay(one)} />
          ))}
        </div>
      </div>
      {/* The key starts another choice at the top of its list */}
      <div key={`${day} ${chosen.join()} ${words}`} className={panelScroll}>
        {listed.length === 0 && <p className="p-4 text-ink-soft">No event fits. Try another day or fewer filters.</p>}
        {[...groups].map(([group, events]) => (
          <section key={group}>
            <h2 className="z-10 border-b border-line bg-surface px-4 pt-4 pb-2 text-3xl font-extrabold tracking-tight md:sticky md:top-0">{group}</h2>
            <ul className="divide-y divide-line border-b border-line">
              {events.map((event) => (
                <EventRow key={event.id} event={event} onOpen={() => setOpened(event.id)}>
                  {event.isOwn ? (
                    <Link to={`/event/${event.id}`} className={`${toolbarButton} relative flex items-center`}>
                      Your event
                    </Link>
                  ) : (
                    <>
                      {event.myPasses === 0 && noPasses(event) && <Badge look="quiet" label={noPasses(event) ?? ""} />}
                      {passButtons(event, { get: `${toolbarButton} relative`, show: `${toolbarButton} relative text-brand-ink` })}
                    </>
                  )}
                </EventRow>
              ))}
            </ul>
          </section>
        ))}
      </div>
      {opened && (
        <DetailsDialog
          // One opened from another page may be left out by a filter
          list={(listed.some(({ id }) => id === opened) ? listed : data).map((event) => ({ id: event.id, event }))}
          first={opened}
          onClose={closeDetails}
          passNote={passNote}
          action={(event, close) =>
            event.isOwn ? (
              <Link to={`/event/${event.id}`} className={mainButton}>
                Manage event
              </Link>
            ) : (
              passButtons(event, { get: event.myPasses > 0 ? plainButton : mainButton, show: mainButton }, close)
            )
          }
        />
      )}
      {wanted && <GetPassesDialog event={wanted} onDone={(first, tickAt) => setShown({ eventId: wanted.id, first, tickAt })} onClose={() => setGetting(null)} />}
      {shown && <PassDialog {...shown} saysWhere onClose={() => setShown(null)} />}
    </>
  );
}

function Choice({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onPress}
      className={`h-10 shrink-0 rounded-md border px-3 font-medium whitespace-nowrap ${on ? "border-brand-ink bg-brand-tint text-brand-ink" : "border-line-strong hover:bg-subtle"}`}
    >
      {label}
    </button>
  );
}

function EventRow({ event, onOpen, children }: { event: ScheduleItem; onOpen: () => void; children: ReactNode }) {
  const { name, visibility, venue, organiser, startsAt, endsAt, pricePaise, peoplePerPass, passesLeft, passesOpen } = event;
  return (
    <li className="relative flex items-start gap-3 px-4 py-3 text-sm hover:bg-subtle sm:items-center sm:gap-4">
      <div className="min-w-0 flex-1 sm:flex sm:items-center sm:gap-4">
        <div className="shrink-0 text-ink-soft max-sm:mb-2 sm:w-36">
          {startsAt && endsAt ? (
            <>
              <p className="text-ink">
                <BigTime at={startsAt} />
              </p>
              <p className="mt-0.5 text-xs tabular-nums">until {formatTime(endsAt)}</p>
            </>
          ) : (
            "Time to be announced"
          )}
        </div>
        <div className={`${rowTexts} flex-1 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]`}>
          <div className="flex flex-wrap items-center gap-x-2">
            <h3 className="min-w-0 text-lg font-semibold wrap-break-word">
              <button type="button" aria-haspopup="dialog" onClick={onOpen} className={rowOpener}>
                {name}
              </button>
            </h3>
            {visibility === "private" && <Badge look="quiet" label="Private" />}
          </div>
          <p className="text-ink-soft wrap-break-word xl:contents">
            <span>{venue ?? "Room to be announced"}</span>
            <span className="xl:hidden"> · </span>
            <span>{organiser}</span>
          </p>
        </div>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-2 sm:flex-row sm:items-center sm:gap-3">
        <span className="text-right font-medium tabular-nums lg:w-28">
          {visibility === "public" && (pricePaise > 0 ? formatRupees(pricePaise) : "Free")}
          {peoplePerPass > 1 && <span className="block text-xs font-normal text-ink-soft">for up to {peoplePerPass} people</span>}
          {!!passesLeft && passesOpen && <span className="block text-xs font-normal text-ink-soft">{passesLeft} left</span>}
        </span>
        {/* On a computer each button has its own place, and a single one takes the last, so all rows line up */}
        <div className="flex flex-col items-end gap-2 sm:flex-row sm:items-center sm:gap-3 lg:grid lg:grid-cols-[6rem_8.5rem] lg:gap-2 lg:[&>:last-child]:col-start-2 lg:[&>a]:justify-center lg:[&>span]:justify-self-center">
          {children}
        </div>
      </div>
    </li>
  );
}
