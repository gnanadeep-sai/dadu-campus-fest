import type { CalendarBooking, CurrentUser, Venue } from "@fest/shared";
import { useRef, useState } from "react";
import { Link } from "react-router";
import { useConfirm } from "../../components/ConfirmDialog";
import { fittedPage, mainButton, pageTitle, panel, plainButton, toolbarButton, toolbarSearch } from "../../components/styles";
import { useBookingWindow, useCalendar, useUnblockRoom, useVenues } from "../../lib/bookings";
import { formatDay, formatRange, nextFullHour } from "../../lib/time";
import { BlockDialog } from "./BlockDialog";
import { BookingHoursDialog } from "./BookingHoursDialog";
import { RequestDialog } from "./RequestDialog";
import { blockedLook, festDays, placeOf, Timeline } from "./Timeline";

// Every venue over the whole fest: when it is booked, and when it is free.
export function VenuesPage({ user }: { user: CurrentUser }) {
  const [search, setSearch] = useState("");
  const [requesting, setRequesting] = useState<{ venueId: string; startsAt: Date } | null>(null);
  const [sent, setSent] = useState(false);
  const [editingHours, setEditingHours] = useState(false);
  const [blocking, setBlocking] = useState(false);
  const unblock = useUnblockRoom();
  const confirm = useConfirm();
  const scroller = useRef<HTMLDivElement>(null);
  const venues = useVenues();
  const bookings = useCalendar();
  const hours = useBookingWindow();

  const { canRequestRooms, canApproveBookings, canManageUsers } = user.permissions;
  const times = hours.data;
  const isOver = times !== undefined && Date.parse(times.closesAt) <= Date.now();
  const firstVenue = venues.data?.[0];
  const shown = (venues.data ?? []).filter(({ name }) => name.toLowerCase().includes(search.trim().toLowerCase()));

  // Nothing can start in the past, so suggest the next full hour instead.
  const notPast = (moment: Date) => (moment.getTime() > Date.now() ? moment : nextFullHour());

  function openRequest(venueId: string, startsAt: Date) {
    setSent(false);
    setRequesting({ venueId, startsAt: notPast(startsAt) });
  }

  async function askToUnblock(block: CalendarBooking, venue: Venue) {
    const question = {
      title: `Unblock ${venue.name}?`,
      details: [formatRange(block.startsAt, block.endsAt), "People can request this time again."],
      action: "Unblock",
    };
    if (await confirm(question)) unblock.mutate(block.id);
  }

  return (
    <section data-own-scroll className={fittedPage}>
      <div className={`${pageTitle} max-sm:flex-wrap`}>
        <div className="min-w-0 max-sm:basis-full">
          <h1 className="text-xl font-semibold">Venues</h1>
          {times && (
            <p className="text-sm text-ink-soft">
              {formatRange(times.opensAt, times.closesAt)}
              {canManageUsers && (
                <button
                  type="button"
                  aria-label="Change the booking hours"
                  onClick={() => setEditingHours(true)}
                  className="ml-2 font-medium text-brand-ink hover:underline"
                >
                  Change
                </button>
              )}
            </p>
          )}
        </div>
        <div className="flex shrink-0 flex-wrap justify-end gap-2">
          {canManageUsers && firstVenue && times && (
            <button type="button" disabled={isOver} onClick={() => setBlocking(true)} className={plainButton}>
              Block rooms
            </button>
          )}
          {canRequestRooms && firstVenue && times && (
            <button
              type="button"
              disabled={isOver}
              title={isOver ? "The booking hours are over" : undefined}
              onClick={() => openRequest(firstVenue.id, new Date(times.opensAt))}
              className={mainButton}
            >
              Request a room
            </button>
          )}
        </div>
      </div>
      {sent && (
        <p role="status" className="mb-3 text-sm">
          Request sent. Follow it in{" "}
          <Link to="/bookings/mine" className="font-medium text-brand-ink underline">
            your bookings
          </Link>
          .
        </p>
      )}

      {unblock.isError && (
        <p role="alert" className="mb-3 text-sm text-danger-ink">
          {unblock.error.message}
        </p>
      )}

      <div className={`${panel} md:flex md:flex-1`}>
        <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-line p-3 text-sm">
          <div className="min-w-32 flex-1">
            <input
              type="search"
              aria-label="Search venues"
              placeholder="Search venues"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className={toolbarSearch}
            />
          </div>
          <div className="flex gap-4 text-xs text-ink-soft md:order-last">
            <span className="flex items-center gap-1.5">
              <span className="size-3 rounded-sm bg-brand" /> Booked
            </span>
            <span className="flex items-center gap-1.5">
              <span className={`size-3 rounded-sm border border-line-strong ${blockedLook}`} /> Blocked
            </span>
            {(canRequestRooms || canApproveBookings) && (
              <span className="flex items-center gap-1.5">
                <span className="size-3 rounded-sm bg-track" /> Requested
              </span>
            )}
          </div>
          {times && (
            <div role="group" aria-label="Go to a day" className="flex max-w-full gap-1 overflow-x-auto [scrollbar-width:none]">
              {festDays(times).map(({ day, start }) => (
                <button
                  key={day}
                  type="button"
                  onClick={() => scroller.current?.scrollTo({ left: placeOf(start, times), behavior: "smooth" })}
                  className={toolbarButton}
                >
                  {formatDay(new Date(start).toISOString())}
                </button>
              ))}
            </div>
          )}
        </div>

        {venues.isError || bookings.isError || hours.isError ? (
          <div role="alert" className="p-4">
            <p>Could not load the venues.</p>
            <button
              type="button"
              onClick={() => {
                venues.refetch();
                bookings.refetch();
                hours.refetch();
              }}
              className={`${mainButton} mt-3`}
            >
              Try again
            </button>
          </div>
        ) : venues.isPending || bookings.isPending || !times ? (
          <p role="status" className="p-4">
            Loading…
          </p>
        ) : shown.length === 0 ? (
          <p className="p-4">{venues.data.length === 0 ? "No venues have been added yet." : "No venue has that name."}</p>
        ) : (
          <Timeline
            venues={shown}
            bookings={bookings.data}
            times={times}
            scroller={scroller}
            onRequest={canRequestRooms && !isOver ? openRequest : undefined}
            onUnblock={canManageUsers ? askToUnblock : undefined}
          />
        )}
      </div>

      {requesting && venues.data && times && (
        <RequestDialog
          venues={venues.data}
          venueId={requesting.venueId}
          startsAt={requesting.startsAt}
          times={times}
          onClose={() => setRequesting(null)}
          onSent={() => setSent(true)}
        />
      )}
      {blocking && venues.data && times && (
        <BlockDialog
          venues={venues.data}
          startsAt={notPast(new Date(times.opensAt))}
          times={times}
          onClose={() => setBlocking(false)}
        />
      )}
      {editingHours && times && <BookingHoursDialog times={times} onClose={() => setEditingHours(false)} />}
    </section>
  );
}
