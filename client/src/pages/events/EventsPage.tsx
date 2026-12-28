import { type CurrentUser, formatRupees, type OwnEvent, type ScheduleItem } from "@fest/shared";
import { useState } from "react";
import { Link, Navigate, NavLink, useParams } from "react-router";
import { useConfirm } from "../../components/ConfirmDialog";
import { fittedPage, mainButton, pageTitle, panel, panelScroll, rowOpener, toolbarButton } from "../../components/styles";
import { useOwnEvents, useSchedule } from "../../lib/events";
import { useGates, useGetPass } from "../../lib/passes";
import { formatDay, formatPlace, formatTime } from "../../lib/time";
import { Badge } from "../bookings/Badge";
import { GateList } from "../gate/GateList";
import { DetailsDialog } from "./DetailsDialog";
import { EventDialog } from "./EventDialog";
import { MyPasses } from "./MyPasses";
import { PassDialog } from "./PassDialog";
import { roomTexts } from "./roomTexts";

// "Schedule" and "My passes" are for everyone, "My events" is for clubs. "Check-in" is there for
// whoever may let people in somewhere: the club of an event, and the helpers it added.
export function EventsPage({ user }: { user: CurrentUser }) {
  const { tab } = useParams();
  const canManage = user.permissions.canManageEvents;
  const gates = useGates();
  const [adding, setAdding] = useState(false);
  const tabs = [
    { to: "/events", label: "Schedule", show: true },
    { to: "/events/passes", label: "My passes", show: true },
    { to: "/events/mine", label: "My events", show: canManage },
    { to: "/events/check-in", label: "Check-in", show: (gates.data?.length ?? 0) > 0 },
  ].filter(({ show }) => show);
  const isWaiting = tab === "check-in" && gates.isPending;
  if (tab && !isWaiting && !tabs.some(({ to }) => to === `/events/${tab}`)) return <Navigate to="/events" replace />;

  return (
    <section data-own-scroll className={fittedPage}>
      <div className={pageTitle}>
        <h1 className="text-xl font-bold">Events</h1>
        {canManage && (
          <button type="button" onClick={() => setAdding(true)} className={mainButton}>
            Add an event
          </button>
        )}
      </div>
      <div className={`${panel} md:flex md:flex-1`}>
        <nav aria-label="Event lists" className="flex shrink-0 gap-6 overflow-x-auto border-b border-line px-4 text-sm font-medium">
          {tabs.map(({ to, label }) => (
            <NavLink
              key={to}
              to={to}
              end
              className={({ isActive }) =>
                `flex h-11 shrink-0 items-center border-b-2 -outline-offset-2 ${
                  isActive ? "border-brand-ink text-brand-ink" : "border-transparent text-ink-soft hover:text-ink"
                }`
              }
            >
              {label}
            </NavLink>
          ))}
        </nav>
        <div className={panelScroll}>
          {tab === "mine" ? (
            <OwnEvents />
          ) : tab === "passes" ? (
            <MyPasses />
          ) : tab === "check-in" ? (
            <GateList gates={gates.data ?? []} />
          ) : (
            <Schedule canGetPasses={user.permissions.canGetPasses} />
          )}
        </div>
      </div>
      {adding && <EventDialog user={user} onClose={() => setAdding(false)} />}
    </section>
  );
}

function Status({ isError, retry }: { isError: boolean; retry: () => void }) {
  return isError ? (
    <div role="alert" className="p-4">
      <p>Could not load the events.</p>
      <button type="button" onClick={retry} className={`${mainButton} mt-3`}>
        Try again
      </button>
    </div>
  ) : (
    <p role="status" className="p-4">
      Loading…
    </p>
  );
}

function Schedule({ canGetPasses }: { canGetPasses: boolean }) {
  const { data, isError, refetch } = useSchedule();
  const getPass = useGetPass();
  const confirm = useConfirm();
  const [shown, setShown] = useState<string | null>(null);
  const [opened, setOpened] = useState<string | null>(null);
  if (!data) return <Status isError={isError} retry={refetch} />;
  if (data.length === 0) return <p className="p-4 text-ink-soft">No events have been announced yet.</p>;

  async function get({ id, name, pricePaise, peoplePerPass, startsAt }: ScheduleItem) {
    const question = {
      title: `Buy a pass for ${name}?`,
      details: [
        `${formatRupees(pricePaise)} is taken from your wallet.${peoplePerPass > 1 ? ` The pass lets in ${peoplePerPass} people, all together.` : ""}`,
        ...(startsAt ? [] : ["The room and time are not decided yet. If the event is cancelled, you get your money back."]),
      ],
      action: `Hold to pay ${formatRupees(pricePaise)}`,
      hold: true,
    };
    if (pricePaise > 0 && !(await confirm(question))) return;
    getPass.mutate({ eventId: id, pricePaise, people: peoplePerPass }, { onSuccess: () => setShown(id) });
  }

  // Why nobody can get a new pass right now, if so.
  const noPasses = ({ hasPass, passesOpen, passesLeft }: ScheduleItem) =>
    hasPass ? null : passesLeft === 0 ? "Sold out" : passesOpen ? null : "Passes stopped";
  const passAction = ({ hasPass, pricePaise }: ScheduleItem) => (hasPass ? "Show pass" : pricePaise > 0 ? "Buy a pass" : "Get a pass");
  const openPass = (event: ScheduleItem) => (event.hasPass ? setShown(event.id) : get(event));

  // The list arrives in order of time, so each day is one group. Events without a room are last.
  const days = new Map<string, ScheduleItem[]>();
  for (const event of data) {
    const day = event.startsAt ? formatDay(event.startsAt) : "Room and time to be announced";
    days.set(day, [...(days.get(day) ?? []), event]);
  }
  const list = [...days].map(([day, events]) => (
    <section key={day}>
      <h2 className="sticky top-0 z-10 border-b border-line bg-surface px-4 py-2 text-sm font-semibold">{day}</h2>
      <ul className="divide-y divide-line border-b border-line">
        {events.map((event) => (
          <li key={event.id} className="relative gap-4 px-4 py-3 text-sm hover:bg-subtle sm:flex">
            <p className="w-40 shrink-0 text-ink-soft tabular-nums max-sm:empty:hidden">
              {event.startsAt && event.endsAt ? `${formatTime(event.startsAt)} – ${formatTime(event.endsAt)}` : "TBA"}
            </p>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2">
                <h3 className="min-w-0 text-base font-semibold wrap-break-word">
                  <button type="button" aria-haspopup="dialog" onClick={() => setOpened(event.id)} className={rowOpener}>
                    {event.name}
                  </button>
                </h3>
                {event.visibility === "private" && <Badge look="quiet" label="Private" />}
              </div>
              <p className="text-ink-soft wrap-break-word">
                {event.venue ?? "Room to be announced"} · {event.organiser}
                {event.startsAt && Date.parse(event.startsAt) <= Date.now() && <span className="font-medium text-brand-ink"> · On now</span>}
              </p>
              {getPass.isError && getPass.variables.eventId === event.id && (
                <p role="alert" className="mt-1 text-danger-ink">
                  {getPass.error.message}
                </p>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-3 self-start max-sm:mt-3">
              <span className="font-medium tabular-nums sm:text-right">
                {event.visibility === "public" && (event.pricePaise > 0 ? formatRupees(event.pricePaise) : "Free")}
                {event.peoplePerPass > 1 && <span className="block text-xs font-normal text-ink-soft">for {event.peoplePerPass} people</span>}
                {!!event.passesLeft && event.passesOpen && !event.hasPass && <span className="block text-xs font-normal text-ink-soft">{event.passesLeft} left</span>}
              </span>
              {event.isOwn ? (
                <Link to={`/event/${event.id}`} className={`${toolbarButton} relative flex items-center`}>
                  Your event
                </Link>
              ) : noPasses(event) ? (
                <Badge look="quiet" label={noPasses(event) ?? ""} />
              ) : (
                (event.hasPass || canGetPasses) && (
                  <button
                    type="button"
                    aria-label={`${passAction(event)} for ${event.name}`}
                    disabled={getPass.isPending}
                    onClick={() => openPass(event)}
                    className={`${toolbarButton} relative ${event.hasPass ? "text-brand-ink" : ""}`}
                  >
                    {passAction(event)}
                  </button>
                )
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  ));
  return (
    <>
      {list}
      {opened && (
        <DetailsDialog
          list={data.map((event) => ({ id: event.id, event }))}
          first={opened}
          onClose={() => setOpened(null)}
          passNote={(event) => noPasses(event) ?? (event.passesLeft === null || event.hasPass ? null : `${event.passesLeft} left`)}
          action={(event, close) =>
            event.isOwn ? (
              <Link to={`/event/${event.id}`} className={mainButton}>
                Manage event
              </Link>
            ) : (
              (event.hasPass || canGetPasses) &&
              !noPasses(event) && (
                <button
                  type="button"
                  disabled={getPass.isPending}
                  onClick={() => {
                    close();
                    openPass(event);
                  }}
                  className={mainButton}
                >
                  {passAction(event)}
                </button>
              )
            )
          }
        />
      )}
      {shown && <PassDialog eventId={shown} saysWhere onClose={() => setShown(null)} />}
    </>
  );
}

function OwnEvents() {
  const { data, isError, refetch } = useOwnEvents();
  if (!data) return <Status isError={isError} retry={refetch} />;
  if (data.length === 0) return <p className="p-4 text-ink-soft">No events yet. Add one, then ask for a room for it.</p>;
  return (
    <ul className="divide-y divide-line">
      {data.map((event) => (
        <li key={event.id}>
          <Link to={`/event/${event.id}`} className="flex items-center justify-between gap-4 px-4 py-3 text-sm -outline-offset-2 hover:bg-subtle">
            <div className="min-w-0">
              <h2 className="text-base font-semibold wrap-break-word">{event.name}</h2>
              <p className="text-ink-soft">{event.room.state === "booked" ? formatPlace(event) : event.cancelled ? "" : roomTexts[event.room.state]}</p>
              <p className="text-ink-soft">{describe(event)}</p>
            </div>
            {event.cancelled ? <Badge look="bad" label="Cancelled" /> : <RoomBadge event={event} />}
          </Link>
        </li>
      ))}
    </ul>
  );
}

const describe = ({ visibility, pricePaise, peoplePerPass, passes, passLimit, passesOpen, guestCount }: OwnEvent) =>
  [
    visibility === "private" ? "Private" : pricePaise > 0 ? formatRupees(pricePaise) : "Free",
    peoplePerPass > 1 && `${peoplePerPass} people per pass`,
    passLimit === null ? `${passes} ${passes === 1 ? "pass" : "passes"}` : `${passes} of ${passLimit} passes`,
    visibility === "public" && !passesOpen && "Passes stopped",
    guestCount > 0 && `${guestCount} ${guestCount === 1 ? "guest" : "guests"}`,
  ]
    .filter(Boolean)
    .join(" · ");

function RoomBadge({ event: { room, endsAt } }: { event: OwnEvent }) {
  if (endsAt && Date.parse(endsAt) <= Date.now()) return <Badge look="quiet" label="Over" />;
  if (room.state === "booked") return <Badge look="good" label="Room confirmed" />;
  return room.state === "waiting" ? <Badge look="quiet" label="Waiting" /> : <Badge look="bad" label="Needs a room" />;
}
