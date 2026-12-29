import { type CurrentUser, type Dashboard, formatRupees } from "@fest/shared";
import { Box, OnNow, Row } from "../../components/Box";
import { mainButton, pageTitle } from "../../components/styles";
import { Phones } from "../../components/Phones";
import { LatestAnnouncements } from "../announcements/LatestAnnouncements";
import { useDashboard } from "../../lib/dashboard";
import { useWithoutRoom } from "../../lib/events";
import { formatDay, formatRange, formatTime } from "../../lib/time";

const number = new Intl.NumberFormat("en-IN");

export function DashboardPage({ user }: { user: CurrentUser }) {
  const { data, isError, refetch } = useDashboard();
  return (
    <section>
      <div className={pageTitle}>
        <h1 className="text-xl font-bold">Dashboard</h1>
        {data && (
          <p className={`text-right text-sm ${isError ? "text-danger-ink" : "text-ink-soft"}`}>
            {isError ? `Cannot reach the server. Last updated ${formatTime(data.at)}` : `Live · ${formatTime(data.at)}`}
          </p>
        )}
      </div>
      <LatestAnnouncements user={user} />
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
    </section>
  );
}

function Numbers({ data: { approvals, bookings, sales, guests, footfall }, user }: { data: Dashboard; user: CurrentUser }) {
  const { canApproveBookings } = user.permissions;
  const roomless = useWithoutRoom(canApproveBookings).data ?? [];
  const bestStall = sales.topStalls[0]?.totalPaise ?? 0; // the longest bar
  return (
    <>
      <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Tile label="Waiting for approval" value={number.format(approvals.waiting)} note={approvals.waiting === 1 ? "room request" : "room requests"} />
        <Tile label="Rooms in use now" value={`${bookings.roomsInUse} of ${bookings.rooms}`} note={`${number.format(bookings.approved)} bookings ahead`} />
        <Tile label="Sales today" value={formatRupees(sales.todayPaise)} note={`${formatRupees(sales.totalPaise)} in total`} />
        <Tile label="Let in today" value={number.format(footfall.today)} note={`${number.format(footfall.total)} in total`} />
      </dl>

      <div className="mt-3 grid gap-3 md:grid-cols-2">
        {roomless.length > 0 && (
          <div className="min-w-0 md:col-span-2">
            <Box title="People have passes, but there is no room yet" link={{ to: "/bookings/no-room", label: "All" }} empty={false}>
              {roomless.slice(0, 4).map((event) => (
                <Row
                  key={event.id}
                  name={event.name}
                  details={
                    <>
                      {event.organiser} · {event.phones.length > 0 ? <Phones phones={event.phones} /> : "no contact number"}
                    </>
                  }
                  value={`${number.format(event.passes)} ${event.passes === 1 ? "pass" : "passes"}${event.takenPaise > 0 ? `, ${formatRupees(event.takenPaise)} paid` : ""}`}
                />
              ))}
            </Box>
          </div>
        )}
        <Box
          title="Oldest requests"
          empty={approvals.oldest.length === 0 && "Nothing is waiting."}
          link={canApproveBookings && approvals.waiting > 0 && { to: "/bookings", label: "Review" }}
        >
          {approvals.oldest.map((request) => (
            <Row
              key={request.id}
              name={request.purpose}
              details={`${request.requestedBy} · asked ${formatDay(request.askedAt)}`}
              value={`${number.format(request.headcount)} pax`}
            />
          ))}
        </Box>

        <Box title="Rooms, now and next" empty={bookings.next.length === 0 && "No bookings are coming up."} link={{ to: "/venues", label: "All venues" }}>
          {bookings.next.map((booking) => (
            <Row
              key={booking.id}
              name={booking.purpose}
              details={`${booking.venue} · ${formatRange(booking.startsAt, booking.endsAt)}`}
              value={<OnNow startsAt={booking.startsAt} />}
            />
          ))}
        </Box>

        <Box title="Top sellers" note={`${formatRupees(sales.couponsPaise)} of coupons bought`} empty={sales.topStalls.length === 0 && "Nothing has been sold yet."}>
          {sales.topStalls.map((stall) => (
            <Row key={stall.id} name={stall.name} value={formatRupees(stall.totalPaise)} share={stall.totalPaise / bestStall} />
          ))}
        </Box>

        <Box title="Main gate" empty={false} link={user.permissions.canManageUsers && guests.waiting > 0 && { to: "/guests", label: "Review" }}>
          <Row name="Attendees inside now" value={number.format(guests.attendeesInside)} />
          <Row name="Guests waiting for approval" value={number.format(guests.waiting)} />
          <Row name="Approved guests who arrived" value={`${number.format(guests.arrived)} of ${number.format(guests.approved)}`} share={guests.approved > 0 ? guests.arrived / guests.approved : 0} />
        </Box>

        <Box
          title="Footfall, now and next"
          empty={footfall.events.length === 0 && "No events are coming up."}
        >
          {footfall.events.map((event) => (
            <Row
              key={event.id}
              name={event.name}
              details={`${event.venue} · ${formatRange(event.startsAt, event.endsAt)}`}
              value={event.expected > 0 ? `${number.format(event.admitted)} of ${number.format(event.expected)} let in` : "No passes yet"}
              share={event.expected > 0 ? event.admitted / event.expected : 0}
            />
          ))}
        </Box>
      </div>
    </>
  );
}

function Tile({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="flex flex-col rounded-xl border border-line-strong bg-surface p-4">
      <dt className="text-sm font-medium text-ink-soft">{label}</dt>
      <dd className="mt-1 text-xl font-bold sm:text-2xl">{value}</dd>
      <dd className="mt-1 text-xs text-ink-soft">{note}</dd>
    </div>
  );
}
