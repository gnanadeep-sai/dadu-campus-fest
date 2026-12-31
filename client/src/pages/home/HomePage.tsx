import { type CurrentUser, isAttendee, isGateOnly, isStallOnly } from "@fest/shared";
import { useState } from "react";
import { Link } from "react-router";
import { MenuIcon } from "../../components/icons";
import { Box, OnNow, Row } from "../../components/Box";
import { Loading } from "../../components/Loading";
import { mainButton, pageTitle } from "../../components/styles";
import { useWaitingRequests } from "../../lib/allotment";
import { useBookings, useBookingWindow } from "../../lib/bookings";
import { useOwnEvents, useSchedule, useWithoutRoom } from "../../lib/events";
import { useAttendeePass } from "../../lib/main-gate";
import { byEvent, useGates, usePasses } from "../../lib/passes";
import { formatEntryTimes, formatPlace } from "../../lib/time";
import { useWallet } from "../../lib/wallet";
import { LatestAnnouncements } from "../announcements/LatestAnnouncements";
import { DashboardPage } from "../dashboard/DashboardPage";
import { PassDialog } from "../events/PassDialog";
import { roomTexts } from "../events/roomTexts";
import { GatePassDialog, InsideBadge } from "../gate/AttendeePassPage";
import { GateHistoryPage } from "../gate/GateHistoryPage";
import { MainGatePage } from "../gate/MainGatePage";
import { SalesPage } from "../payments/SalesPage";
import { WalletBox } from "../wallet/Balance";
import { Program } from "./Program";

const SHOWN = 4; // in each box; the link above it opens the whole list
const isOver = ({ endsAt }: { endsAt: string | null }) => endsAt !== null && Date.parse(endsAt) <= Date.now();

// The page at "/". It follows what people may do, not the name of their role, so it also fits roles
// that an admin creates.
export function HomePage({ user }: { user: CurrentUser }) {
  const { permissions } = user;
  if (permissions.canViewDashboard) return <DashboardPage user={user} />;
  if (isStallOnly(permissions) || isGateOnly(permissions)) {
    return (
      // Their page fits the window, so it gets the height that the announcement leaves.
      <div className="flex flex-col md:h-full">
        <LatestAnnouncements shown={1} />
        <div className="md:min-h-0 md:flex-1">
          {isStallOnly(permissions) ? <SalesPage user={user} /> : permissions.canCheckInGuests ? <MainGatePage user={user} /> : <GateHistoryPage user={user} />}
        </div>
      </div>
    );
  }
  // People who run something see their work first. For everyone else it is the pass they have to
  // show at a door, and the wallet right after it.
  const works = permissions.canApproveBookings || permissions.canManageEvents;
  return (
    <section>
      <div className={pageTitle}>
        <h1 className="min-w-0 text-xl font-bold wrap-break-word">Hi, {user.displayName}</h1>
      </div>
      <LatestAnnouncements shown={1} />
      {isAttendee(user.role) && <GatePass />}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {permissions.canApproveBookings && <Requests userId={user.id} />}
        {permissions.canApproveBookings && <NoRoom />}
        {permissions.canManageEvents && <OwnEvents />}
        <CheckIn />
        {works && <ComingUp />}
        {/* These two stand side by side, because the balance gets as tall as the box beside it */}
        {permissions.canGetPasses && <Passes />}
        {permissions.canUseWallet && <Wallet />}
      </div>
      {!works && <Program />}
    </section>
  );
}

// What a box says while it has nothing to list.
const emptyText = ({ data, isError, refetch }: { data: unknown[] | undefined; isError: boolean; refetch: () => void }, nothing: string) =>
  data ? data.length === 0 && nothing : <Loading what="this list" failed={isError} onRetry={refetch} />;

function GatePass() {
  const { data: pass } = useAttendeePass(); // asks again every few seconds, so the open popup follows a scan
  const [open, setOpen] = useState(false);
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-line-strong bg-surface p-4">
      <div className="min-w-0">
        <h2 className="flex items-center gap-2 text-base font-semibold">
          <span className="text-brand-ink">
            <MenuIcon name="gate" />
          </span>
          Main gate {pass && <InsideBadge isInside={pass.isInside} />}
        </h2>
        {pass && <p className="mt-1 text-sm text-ink-soft">Entry times: {formatEntryTimes(pass)}</p>}
      </div>
      <button type="button" disabled={!pass} onClick={() => setOpen(true)} className={mainButton}>
        <MenuIcon name="pass" />
        Show gate pass
      </button>
      {open && pass && <GatePassDialog pass={pass} onClose={() => setOpen(false)} />}
    </div>
  );
}

function Wallet() {
  const { data } = useWallet(1);
  return data && <WalletBox balancePaise={data.balancePaise} lines={data.lines} />;
}

// An admin chooses one kind of request for the whole fest, so only that kind can be waiting.
function Requests({ userId }: { userId: string }) {
  const flexible = useBookingWindow().data?.flexible;
  const flexibleOnes = useWaitingRequests(flexible === true);
  const normalOnes = useBookings("waiting", flexible === false);
  const requests = flexible ? flexibleOnes : normalOnes;
  const list = requests.data ?? [];
  return (
    <Box title={list.length > 0 ? `Room requests (${list.length})` : "Room requests"} icon="room" empty={emptyText(requests, "Nothing is waiting.")} link={list.length > 0 && { to: "/bookings/requests", label: "Review" }}>
      {list.slice(0, SHOWN).map(({ id, purpose, requestedBy, headcount }) => (
        <Row key={id} name={purpose} to="/bookings/requests" details={requestedBy.id === userId ? "Your own, so someone else decides" : requestedBy.name} value={`${headcount.toLocaleString("en-IN")} people`} />
      ))}
    </Box>
  );
}

function NoRoom() {
  const events = useWithoutRoom(true);
  return (
    <Box title="Passes out, but no room yet" icon="clock" empty={emptyText(events, "Every event with passes has a room.")} link={!!events.data?.length && { to: "/bookings/no-room", label: "All" }}>
      {events.data?.slice(0, SHOWN).map(({ id, name, organiser, passes }) => (
        <Row key={id} name={name} to={`/events?event=${id}`} details={organiser} value={`${passes} ${passes === 1 ? "pass" : "passes"}`} />
      ))}
    </Box>
  );
}

function OwnEvents() {
  const events = useOwnEvents();
  const ahead = events.data?.filter((event) => !event.cancelled && !isOver(event));
  return (
    <Box title="My events" icon="calendar" empty={emptyText({ ...events, data: ahead }, "No events ahead.")} link={{ to: "/events/mine", label: ahead?.length === 0 ? "Add an event" : "All" }}>
      {ahead?.slice(0, SHOWN).map((event) => (
        <Row
          key={event.id}
          name={event.name}
          to={`/event/${event.id}`}
          details={event.room.state === "booked" ? formatPlace(event) : roomTexts[event.room.state]}
          value={`${event.passes} ${event.passes === 1 ? "pass" : "passes"}`}
        />
      ))}
    </Box>
  );
}

// Only for people who may let others in somewhere.
function CheckIn() {
  const { data } = useGates();
  if (!data?.length) return null;
  return (
    <Box title="Check people in" icon="scan" empty={false} link={{ to: "/events/check-in", label: "All" }}>
      {data.slice(0, SHOWN).map((gate) => (
        <Row key={gate.id} name={gate.name} to={`/check-in/${gate.id}`} details={formatPlace(gate)} value={`${gate.admitted} of ${gate.expected} let in`} />
      ))}
    </Box>
  );
}

function Passes() {
  const passes = usePasses();
  const [shown, setShown] = useState<string | null>(null);
  const usable = passes.data && byEvent(passes.data.filter((pass) => !pass.cancelled && !pass.checkedInAt && !isOver(pass.event)));
  return (
    <Box title="My passes" icon="pass" empty={
        usable?.length === 0 ? (
          <>
            <p>No passes to use.</p>
            <Link to="/events" className="mt-1 inline-block font-medium text-brand-ink hover:underline">
              See the schedule
            </Link>
          </>
        ) : (
          emptyText({ ...passes, data: usable }, "")
        )
      } link={{ to: "/events/passes", label: "All" }}>
      {usable?.slice(0, SHOWN).map(({ id, event, passes: mine }) => (
        <Row
          key={id}
          name={event.name}
          onOpen={() => setShown(event.id)}
          details={formatPlace(event)}
          value={<span className="font-medium text-brand-ink">{mine.length > 1 ? `Show ${mine.length} passes` : "Show pass"}</span>}
        />
      ))}
      {shown && <PassDialog eventId={shown} onClose={() => setShown(null)} />}
    </Box>
  );
}

// For people who run something. Everyone else gets the poster in Program.tsx.
function ComingUp() {
  const events = useSchedule();
  return (
    <Box title="Events, now and next" icon="clock" empty={emptyText(events, "No events have been announced yet.")} link={{ to: "/events", label: "Schedule" }}>
      {events.data?.slice(0, SHOWN).map((event) => (
        <Row key={event.id} name={event.name} to={`/events?event=${event.id}`} details={formatPlace(event)} value={event.startsAt && <OnNow startsAt={event.startsAt} />} />
      ))}
    </Box>
  );
}
