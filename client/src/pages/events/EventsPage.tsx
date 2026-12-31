import { type CurrentUser, formatRupees, type OwnEvent } from "@fest/shared";
import { useState } from "react";
import { Link, Navigate, useParams } from "react-router";
import { MenuIcon } from "../../components/icons";
import { Loading } from "../../components/Loading";
import { fittedPage, mainButton, pageTitle, panel, panelScroll, rowTexts } from "../../components/styles";
import { LinkTabs } from "../../components/Tabs";
import { useOwnEvents } from "../../lib/events";
import { useGates } from "../../lib/passes";
import { formatPlace } from "../../lib/time";
import { Badge } from "../bookings/Badge";
import { GateList } from "../gate/GateList";
import { EventDialog } from "./EventDialog";
import { MyPasses } from "./MyPasses";
import { roomTexts } from "./roomTexts";
import { Schedule } from "./Schedule";

// "Schedule" and "My passes" are for everyone, "My events" is for clubs. "Check-in" is there for
// whoever may let people in somewhere: the club of an event, and the helpers it added.
export function EventsPage({ user }: { user: CurrentUser }) {
  const { tab } = useParams();
  const canManage = user.permissions.canManageEvents;
  const gates = useGates();
  const [adding, setAdding] = useState(false);
  const tabs = [
    { to: "/events", label: "Schedule", end: true, show: true },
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
        <LinkTabs label="Pages of Events" tabs={tabs} />
        {canManage && (
          <button type="button" onClick={() => setAdding(true)} className={mainButton}>
            <MenuIcon name="plus" />
            Add an event
          </button>
        )}
      </div>
      <div className={`${panel} md:flex`}>
        {!tab ? (
          <Schedule canGetPasses={user.permissions.canGetPasses} />
        ) : (
          <div className={panelScroll}>
            {tab === "mine" ? (
              <OwnEvents />
            ) : tab === "passes" ? (
              <MyPasses />
            ) : (
              <GateList gates={gates.data ?? []} />
            )}
          </div>
        )}
      </div>
      {adding && <EventDialog user={user} onClose={() => setAdding(false)} />}
    </section>
  );
}

function OwnEvents() {
  const { data, isError, refetch } = useOwnEvents();
  if (!data) return <Loading what="the events" failed={isError} onRetry={refetch} inPanel />;
  if (data.length === 0) return <p className="p-4 text-ink-soft">No events yet. Add one, then ask for a room for it.</p>;
  return (
    <ul className="divide-y divide-line">
      {data.map((event) => (
        <li key={event.id}>
          <Link to={`/event/${event.id}`} className="flex justify-between gap-x-4 gap-y-1.5 px-4 py-3 text-sm -outline-offset-2 max-sm:flex-col max-sm:items-start sm:items-center hover:bg-subtle">
            <div className={`${rowTexts} max-w-full xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)_minmax(0,2fr)]`}>
              <h2 className="text-base font-semibold wrap-break-word">{event.name}</h2>
              <p className="text-ink-soft">{event.room.state === "booked" && formatPlace(event)}</p>
              <p className="text-ink-soft">{describe(event)}</p>
            </div>
            <div className="shrink-0 xl:w-36 xl:text-right">{event.cancelled ? <Badge look="bad" label="Cancelled" /> : <RoomBadge event={event} />}</div>
          </Link>
        </li>
      ))}
    </ul>
  );
}

const describe = ({ visibility, pricePaise, peoplePerPass, passes, passLimit, passesOpen, guestCount }: OwnEvent) =>
  [
    visibility === "private" ? "Private" : pricePaise > 0 ? formatRupees(pricePaise) : "Free",
    peoplePerPass > 1 && `up to ${peoplePerPass} people per pass`,
    passLimit === null ? `${passes} ${passes === 1 ? "pass" : "passes"}` : `${passes} of ${passLimit} passes`,
    visibility === "public" && !passesOpen && "Passes stopped",
    guestCount > 0 && `${guestCount} ${guestCount === 1 ? "guest" : "guests"}`,
  ]
    .filter(Boolean)
    .join(" · ");

function RoomBadge({ event: { room, endsAt } }: { event: OwnEvent }) {
  if (endsAt && Date.parse(endsAt) <= Date.now()) return <Badge look="quiet" label="Over" />;
  return <Badge look={room.state === "booked" ? "good" : room.state === "waiting" ? "quiet" : "bad"} label={roomTexts[room.state]} />;
}
