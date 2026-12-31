import { type CurrentUser, type Dashboard, formatRupees } from "@fest/shared";
import { useState } from "react";
import { Link } from "react-router";
import { MenuIcon, type menuIcons } from "../../components/icons";
import { Box, OnNow, Row } from "../../components/Box";
import { Loading } from "../../components/Loading";
import { pageTitle, plainButton, rowOpener } from "../../components/styles";
import { AnnouncementDialog } from "../announcements/AnnouncementDialog";
import { LatestAnnouncements } from "../announcements/LatestAnnouncements";
import { useDashboard } from "../../lib/dashboard";
import { useWithoutRoom } from "../../lib/events";
import { formatDay, formatRange, formatTime } from "../../lib/time";

const number = new Intl.NumberFormat("en-IN");

export function DashboardPage({ user }: { user: CurrentUser }) {
  const { data, isError, refetch } = useDashboard();
  const [posting, setPosting] = useState(false);
  return (
    <section>
      <div className={pageTitle}>
        <div className="min-w-0">
          <h1 className="text-xl font-bold">Dashboard</h1>
          {data && (
            <p className={`text-sm ${isError ? "text-danger-ink" : "text-ink-soft"}`}>
              {isError ? `Cannot reach the server. Last updated ${formatTime(data.at)}` : `Live · ${formatTime(data.at)}`}
            </p>
          )}
        </div>
        {user.permissions.canManageUsers && (
          <button type="button" onClick={() => setPosting(true)} className={plainButton}>
            <MenuIcon name="news" />
            Post announcement
          </button>
        )}
      </div>
      {data ? (
        <Numbers data={data} user={user} />
      ) : (
        <Loading what="the dashboard" failed={isError} onRetry={refetch} />
      )}
      {posting && <AnnouncementDialog onClose={() => setPosting(false)} />}
    </section>
  );
}

// What the log calls the two kinds of sales and their refunds.
const STALL_SALES = "wallet.pay,wallet.refund";
const PASS_SALES = "passes.get,passes.remove";

const plural = (total: number, one: string, many: string) => (total === 1 ? one : many);

// First what waits for a decision, then how the fest is going.
function Numbers({ data: { approvals, bookings, sales, guests, footfall }, user }: { data: Dashboard; user: CurrentUser }) {
  const { canApproveBookings, canManageUsers, canSeeGateHistory } = user.permissions;
  const roomless = useWithoutRoom(canApproveBookings).data ?? [];
  const [oldest] = approvals.oldest;
  // Where a number comes from. The log is only for people who manage users.
  const inLog = (filter: string) => (canManageUsers ? `/log?${filter}` : undefined);
  // The bars compare each seller with the best one in the same list.
  const sellers = (list: Dashboard["sales"]["topStalls"], actions: string) =>
    list.map(({ id, name, totalPaise }) => (
      <Row key={id} name={name} to={inLog(`person=${id}&actions=${actions}`)} value={formatRupees(totalPaise)} share={totalPaise / (list[0]?.totalPaise ?? totalPaise)} />
    ));
  const waiting = [
    {
      total: approvals.waiting,
      label: plural(approvals.waiting, "room request", "room requests"),
      note: oldest && `Oldest: ${oldest.purpose}, asked ${formatDay(oldest.askedAt)}`,
      to: canApproveBookings ? "/bookings/requests" : undefined,
    },
    { total: guests.waiting, label: plural(guests.waiting, "guest to approve", "guests to approve"), note: "From outside the campus", to: canManageUsers ? "/guests" : undefined },
    {
      total: roomless.length,
      label: plural(roomless.length, "event with passes but no room", "events with passes but no room"),
      note: roomless.map(({ name }) => name).join(", "),
      to: "/bookings/no-room",
    },
  ].filter(({ total }) => total > 0);
  return (
    <>
      <h2 className="mb-2 text-base font-semibold">Needs you</h2>
      {waiting.length === 0 ? (
        <p className="rounded-xl border border-line-strong bg-surface p-4 text-sm text-ink-soft">Nothing is waiting for a decision.</p>
      ) : (
        <ul className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {waiting.map(({ total, label, note, to }) => (
            <li key={label} className={`relative rounded-xl border border-brand-ink bg-surface p-4 ${to ? "hover:bg-subtle" : ""}`}>
              <p className="font-semibold">
                <span className="mr-2 text-2xl font-bold tabular-nums">{number.format(total)}</span>
                {to ? (
                  <Link to={to} className={rowOpener}>
                    {label}
                  </Link>
                ) : (
                  label
                )}
              </p>
              {note && (
                <p title={note} className="mt-1 truncate text-xs text-ink-soft">
                  {note}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}

      <h2 className="mt-6 mb-2 text-base font-semibold">Right now</h2>
      <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Tile
          label="Attendees inside"
          icon="person"
          value={number.format(guests.attendeesInside)}
          note={`${number.format(guests.arrived)} of ${number.format(guests.approved)} guests arrived`}
          to={canSeeGateHistory ? "/main-gate/history/attendees" : undefined}
        />
        <Tile label="Rooms in use" icon="room" value={`${bookings.roomsInUse} of ${bookings.rooms}`} note={`${number.format(bookings.approved)} ${plural(bookings.approved, "booking", "bookings")} ahead`} to="/venues" />
        <Tile label="Sales today" icon="wallet" value={formatRupees(sales.todayPaise)} note={`${formatRupees(sales.totalPaise)} in total`} to={inLog(`actions=${STALL_SALES},${PASS_SALES}`)} />
        <Tile label="Let in today" icon="gate" value={number.format(footfall.today)} note={`${number.format(footfall.total)} in total`} to={inLog("actions=passes.scan")} />
      </dl>

      {/* Three boxes beside each other, or the two lists of sellers below the events */}
      <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
        <Box className="md:max-xl:col-span-2" title="Now and next" icon="calendar" empty={footfall.events.length === 0 && "No events are coming up."} link={{ to: "/events", label: "Schedule" }}>
          {footfall.events.map((event) => (
            <Row
              key={event.id}
              name={event.name}
              to={`/events?event=${event.id}`}
              details={
                <>
                  {Date.parse(event.startsAt) <= Date.now() && (
                    <>
                      <OnNow startsAt={event.startsAt} /> ·{" "}
                    </>
                  )}
                  {event.venue} · {formatRange(event.startsAt, event.endsAt)}
                </>
              }
              value={event.expected > 0 ? `${number.format(event.admitted)} of ${number.format(event.expected)} let in` : "No passes yet"}
              share={event.expected > 0 ? event.admitted / event.expected : 0}
            />
          ))}
        </Box>

        <Box title="Top stalls" icon="sales" note={`${formatRupees(sales.couponsPaise)} of coupons bought`} empty={sales.topStalls.length === 0 && "No stall has sold anything yet."}>
          {sellers(sales.topStalls, STALL_SALES)}
        </Box>
        <Box title="Top clubs" icon="pass" note="From event passes" empty={sales.topClubs.length === 0 && "No passes have been sold yet."}>
          {sellers(sales.topClubs, PASS_SALES)}
        </Box>
        <LatestAnnouncements className="col-span-full" />
      </div>
    </>
  );
}

function Tile({ label, icon, value, note, to }: { label: string; icon: keyof typeof menuIcons; value: string; note: string; to: string | undefined }) {
  return (
    <div className={`relative flex flex-col rounded-xl border border-line-strong bg-surface p-4 max-sm:p-3 ${to ? "hover:bg-subtle" : ""}`}>
      {/* It grows, so the numbers of neighbours line up when one label needs two lines */}
      <dt className="flex grow items-start gap-2 text-sm font-medium text-ink-soft">
        <span className="text-brand-ink">
          <MenuIcon name={icon} />
        </span>
        {to ? (
          <Link to={to} className={rowOpener}>
            {label}
          </Link>
        ) : (
          label
        )}
      </dt>
      <dd className="mt-1 text-xl font-bold sm:text-2xl">{value}</dd>
      <dd className="mt-1 text-xs text-ink-soft">{note}</dd>
    </div>
  );
}
