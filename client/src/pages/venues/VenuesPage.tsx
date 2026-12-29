import { type CalendarBooking, type CurrentUser, LIMITS, type Venue } from "@fest/shared";
import { useRef, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { useConfirm } from "../../components/ConfirmDialog";
import { MoreMenu } from "../../components/MoreMenu";
import { fittedPage, mainButton, pageTitle, panel, plainButton, toolbarSearch } from "../../components/styles";
import { SectionTabs } from "../../components/Tabs";
import { useBookingWindow, useCalendar, useUnblockRoom } from "../../lib/bookings";
import { formatRange, notPast } from "../../lib/time";
import { useVenues } from "../../lib/venues";
import { ImportVenuesDialog } from "./ImportVenuesDialog";
import { AddVenueDialog, EditVenueDialog } from "./VenueDialog";
import { BlockDialog } from "./BlockDialog";
import { BookingSettingsDialog } from "./BookingSettingsDialog";
import { RequestDialog } from "./RequestDialog";
import { blockedLook, DayButtons, LegendItem, Timeline } from "./Timeline";

// Every venue over the whole fest: when it is booked, and when it is free.
export function VenuesPage({ user }: { user: CurrentUser }) {
  const [params] = useSearchParams();
  const [search, setSearch] = useState(params.get("find") ?? ""); // links from the dashboard open one venue
  const [requesting, setRequesting] = useState<{ venueId: string | null; startsAt: Date } | null>(null);
  const [sent, setSent] = useState(false);
  const [editingSettings, setEditingSettings] = useState(false);
  const [blocking, setBlocking] = useState(false);
  const [adding, setAdding] = useState<"one" | "file" | null>(null);
  const [editing, setEditing] = useState<Venue | null>(null);
  const unblock = useUnblockRoom();
  const confirm = useConfirm();
  const scroller = useRef<HTMLDivElement>(null);
  const venues = useVenues();
  const bookings = useCalendar();
  const hours = useBookingWindow();

  const { canRequestRooms, canManageUsers } = user.permissions;
  const times = hours.data;
  const isOver = times !== undefined && Date.parse(times.closesAt) <= Date.now();
  const canAsk = times !== undefined && times.accepting && !isOver;
  const firstVenue = venues.data?.[0];
  const shown = (venues.data ?? []).filter(({ name }) => name.toLowerCase().includes(search.trim().toLowerCase()));

  function openRequest(venueId: string | null, startsAt: Date) {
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

  // For admins. Next to each other on a computer, behind one button where there is less room.
  const others = canManageUsers
    ? [
        { label: "Booking settings", onPress: () => setEditingSettings(true), disabled: !times },
        { label: "Block rooms", onPress: () => setBlocking(true), disabled: isOver || !firstVenue || !times },
        { label: "Add venues", onPress: () => setAdding("one"), disabled: false },
      ]
    : [];

  return (
    <section data-own-scroll data-wide className={fittedPage}>
      <div className={`${pageTitle} max-sm:flex-wrap`}>
        <div className="min-w-0">
          <h1 className="text-xl font-bold">{canRequestRooms || user.permissions.canApproveBookings ? "Rooms" : "Venues"}</h1>
          {times && (
            <p className="text-sm text-ink-soft">
              {formatRange(times.opensAt, times.closesAt)}
              {!times.accepting && " · Room requests are stopped right now"}
            </p>
          )}
        </div>
        <div className="flex shrink-0 gap-2">
          {others.map(({ label, onPress, disabled }) => (
            <button key={label} type="button" disabled={disabled} onClick={onPress} className={`${plainButton} max-lg:hidden`}>
              {label}
            </button>
          ))}
          <MoreMenu items={others} className="lg:hidden" />
          {canRequestRooms && firstVenue && times && (
            <button
              type="button"
              disabled={!canAsk}
              title={isOver ? "The booking hours are over" : undefined}
              onClick={() => openRequest(null, new Date(times.opensAt))}
              className={mainButton}
            >
              Request a room
            </button>
          )}
        </div>
      </div>
      <SectionTabs user={user} of="venues" />
      {sent && (
        <p role="status" className="mb-3 text-sm">
          Request sent. Follow it in{" "}
          <Link to="/bookings/mine" className="font-medium text-brand-ink underline">
            your requests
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
              maxLength={LIMITS.search}
              onChange={(event) => setSearch(event.target.value)}
              className={toolbarSearch}
            />
          </div>
          <div className="flex gap-4 text-xs text-ink-soft md:order-last">
            <LegendItem look="bg-brand" label="Booked" />
            <LegendItem look={`border border-line-strong ${blockedLook}`} label="Blocked" />
            {bookings.data?.some(({ status }) => status === "pending") && <LegendItem look="bg-track" label="Requested" />}
          </div>
          {times && <DayButtons times={times} scroller={scroller} />}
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
            onRequest={canRequestRooms && canAsk ? openRequest : undefined}
            onUnblock={canManageUsers ? askToUnblock : undefined}
            onEdit={canManageUsers ? setEditing : undefined}
          />
        )}
      </div>

      {requesting && venues.data && times && (
        <RequestDialog
          user={user}
          venues={venues.data}
          bookings={bookings.data ?? []}
          wanted={requesting.venueId ? { venueId: requesting.venueId, startsAt: requesting.startsAt.toISOString() } : null}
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
      {adding === "one" && <AddVenueDialog onClose={() => setAdding(null)} onUpload={() => setAdding("file")} />}
      {adding === "file" && <ImportVenuesDialog onClose={() => setAdding(null)} />}
      {editing && <EditVenueDialog venue={editing} onClose={() => setEditing(null)} />}
      {editingSettings && times && <BookingSettingsDialog times={times} onClose={() => setEditingSettings(false)} />}
    </section>
  );
}
