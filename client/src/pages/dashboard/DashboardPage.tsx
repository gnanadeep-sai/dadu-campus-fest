import { type CurrentUser, type Dashboard, formatRupees } from "@fest/shared";
import { useState } from "react";
import { Link } from "react-router";
import { Box, OnNow, Row } from "../../components/Box";
import { mainButton, pageTitle, plainButton, rowOpener } from "../../components/styles";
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
    <section data-wide>
      <div className={pageTitle}>
        <div>
          <h1 className="text-xl font-bold">Dashboard</h1>
          {data && (
            <p className={`text-sm ${isError ? "text-danger-ink" : "text-ink-soft"}`}>
              {isError ? `Cannot reach the server. Last updated ${formatTime(data.at)}` : `Live · ${formatTime(data.at)}`}
            </p>
          )}
        </div>
        {user.permissions.canManageUsers && (
          <button type="button" onClick={() => setPosting(true)} className={plainButton}>
            Post announcement
          </button>
        )}
      </div>
      {data ? (
        <Numbers data={data} user={user} />
      ) : isError ? (
        <div role="alert">
          <p>Could not load the dashboard.</p>
          <button type="button" onClick={() => refetch()} className={`${mainButton} mt-3`}>
            Try again
          </button>
        </div>
      ) : (
        <p role="status">Loading…</p>
      )}
      {posting && <AnnouncementDialog onClose={() => setPosting(false)} />}
    </section>
  );
}

const plural = (total: number, one: string, many: string) => (total === 1 ? one : many);

// First what waits for a decision, then how the fest is going.
function Numbers({ data: { approvals, bookings, sales, guests, footfall }, user }: { data: Dashboard; user: CurrentUser }) {
  const { canApproveBookings, canManageUsers, canSeeGateHistory } = user.permissions;
  const roomless = useWithoutRoom(canApproveBookings).data ?? [];
  const bestStall = sales.topStalls[0]?.totalPaise ?? 0; // the longest bar
  const [oldest] = approvals.oldest;
  // Where a number comes from. The log is only for people who manage users.
  const inLog = (filter: string) => (canManageUsers ? `/log?${filter}` : undefined);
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
        <ul className="grid gap-3 md:grid-cols-3">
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
              {note && <p className="mt-1 truncate text-xs text-ink-soft">{note}</p>}
            </li>
          ))}
        </ul>
      )}

      <h2 className="mt-6 mb-2 text-base font-semibold">Right now</h2>
      <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Tile
          label="Attendees inside"
          value={number.format(guests.attendeesInside)}
          note={`${number.format(guests.arrived)} of ${number.format(guests.approved)} guests arrived`}
          to={canSeeGateHistory ? "/main-gate/history/attendees" : undefined}
        />
        <Tile label="Rooms in use" value={`${bookings.roomsInUse} of ${bookings.rooms}`} note={`${number.format(bookings.approved)} ${plural(bookings.approved, "booking", "bookings")} ahead`} to="/venues" />
        <Tile label="Sales today" value={formatRupees(sales.todayPaise)} note={`${formatRupees(sales.totalPaise)} in total`} to={inLog("actions=wallet.pay,wallet.refund")} />
        <Tile label="Let in today" value={number.format(footfall.today)} note={`${number.format(footfall.total)} in total`} to={inLog("actions=passes.scan")} />
      </dl>

      <div className="mt-3 grid gap-3 md:grid-cols-2">
        <Box title="Footfall, now and next" empty={footfall.events.length === 0 && "No events are coming up."} link={{ to: "/events", label: "Schedule" }}>
          {footfall.events.map((event) => (
            <Row
              key={event.id}
              name={event.name}
              to={`/events?event=${event.id}`}
              details={`${event.venue} · ${formatRange(event.startsAt, event.endsAt)}`}
              value={event.expected > 0 ? `${number.format(event.admitted)} of ${number.format(event.expected)} let in` : "No passes yet"}
              share={event.expected > 0 ? event.admitted / event.expected : 0}
            />
          ))}
        </Box>

        <Box title="Rooms, now and next" empty={bookings.next.length === 0 && "No bookings are coming up."} link={{ to: "/venues", label: "Calendar" }}>
          {bookings.next.map((booking) => (
            <Row
              key={booking.id}
              name={booking.purpose}
              to={`/venues?find=${encodeURIComponent(booking.venue)}`}
              details={`${booking.venue} · ${formatRange(booking.startsAt, booking.endsAt)}`}
              value={<OnNow startsAt={booking.startsAt} />}
            />
          ))}
        </Box>

        <Box title="Top sellers" note={`${formatRupees(sales.couponsPaise)} of coupons bought`} empty={sales.topStalls.length === 0 && "Nothing has been sold yet."}>
          {sales.topStalls.map((stall) => (
            <Row key={stall.id} name={stall.name} to={inLog(`person=${stall.id}&actions=wallet.pay,wallet.refund`)} value={formatRupees(stall.totalPaise)} share={stall.totalPaise / bestStall} />
          ))}
        </Box>
        <LatestAnnouncements className="" />
      </div>
    </>
  );
}

function Tile({ label, value, note, to }: { label: string; value: string; note: string; to: string | undefined }) {
  return (
    <div className={`relative flex flex-col rounded-xl border border-line-strong bg-surface p-4 ${to ? "hover:bg-subtle" : ""}`}>
      <dt className="text-sm font-medium text-ink-soft">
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
