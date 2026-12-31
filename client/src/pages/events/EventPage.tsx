import { type CurrentUser, type EventHelper, type EventPage as Event, formatRupees, type Guest, type PassHolder } from "@fest/shared";
import { useState } from "react";
import { Link, useParams } from "react-router";
import { useConfirm } from "../../components/ConfirmDialog";
import { Dialog } from "../../components/Dialog";
import { ArrowIcon, DeleteIcon, EditIcon, MenuIcon } from "../../components/icons";
import { Loading } from "../../components/Loading";
import { MoreMenu } from "../../components/MoreMenu";
import { Phones } from "../../components/Phones";
import { Problem } from "../../components/Problem";
import { backLink, deleteButton, mainButton, pageTitle, panel, plainButton, rowTexts, toolbarButton } from "../../components/styles";
import { tabLook } from "../../components/Tabs";
import { useBookingWindow, useCalendar } from "../../lib/bookings";
import { useCancelEvent, useEvent, useRemoveFrom, useSetPassesOpen } from "../../lib/events";
import { useRemoveGuest } from "../../lib/guests";
import { formatMoment, formatPlace, notPast } from "../../lib/time";
import { useVenues } from "../../lib/venues";
import { Badge } from "../bookings/Badge";
import { GuestFacts } from "../guests/GuestFacts";
import { RequestDialog } from "../venues/RequestDialog";
import { AnnouncementDialog } from "../announcements/AnnouncementDialog";
import { AnnouncementList } from "../announcements/AnnouncementList";
import { EmailsDialog } from "./EmailsDialog";
import { EventDialog } from "./EventDialog";
import { GettingReady } from "./GettingReady";
import { GuestDialog } from "./GuestDialog";
import { PassHolders } from "./PassHolders";
import { isNotFound } from "../../lib/api";
import { NotFoundPage } from "../NotFoundPage";
import { ShareButton } from "./ShareButton";
import { roomTexts } from "./roomTexts";

const badges = {
  waiting: { label: "Waiting for an admin", look: "quiet" },
  approved: { label: "Approved", look: "good" },
  rejected: { label: "Rejected", look: "bad" },
  revoked: { label: "QR revoked", look: "bad" },
} as const;

type Tab = "people" | "guests" | "helpers" | "announcements";

// One event as its club sees it: the details, who has a pass, the guests, and who helps scan.
export function EventPage({ user }: { user: CurrentUser }) {
  const { eventId = "" } = useParams();
  const { data: event, isError, error, refetch } = useEvent(eventId);
  const [tab, setTab] = useState<Tab>("people");
  const [open, setOpen] = useState<"event" | "room" | "guest" | "people" | "helpers" | "announcement" | Guest | null>(null);
  const removeGuest = useRemoveGuest(eventId);
  const removePerson = useRemoveFrom(eventId, "people");
  const removeHelper = useRemoveFrom(eventId, "helpers");
  const cancel = useCancelEvent(eventId);
  const setPassesOpen = useSetPassesOpen(eventId);
  const confirm = useConfirm();

  if (!event) {
    if (isNotFound(error)) return <NotFoundPage />;
    return <Loading what="the event" failed={isError} onRetry={refetch} />;
  }
  const isOver = event.endsAt !== null && Date.parse(event.endsAt) <= Date.now();
  const hasStarted = event.startsAt !== null && Date.parse(event.startsAt) <= Date.now();
  const canChange = !event.cancelled && !isOver;
  const needsRoom = canChange && event.room.state !== "booked" && event.room.state !== "waiting";
  const askForRoom = needsRoom && user.permissions.canRequestRooms ? () => setOpen("room") : undefined;
  const problem = removeGuest.error ?? removePerson.error ?? removeHelper.error ?? cancel.error ?? setPassesOpen.error;

  async function askRemoveGuest(guest: Guest) {
    const question = {
      title: `Remove ${guest.name}?`,
      details: [guest.status === "approved" ? "They are taken off the list and their QR stops working." : "The request is cancelled."],
      action: "Remove",
      danger: true,
    };
    if (await confirm(question)) removeGuest.mutate(guest.id);
  }

  async function askRemovePerson({ id, name, paidPaise }: PassHolder) {
    const paid = paidPaise > 0;
    const question = {
      title: paid ? `Refund ${name}?` : `Remove ${name}?`,
      details: ["Their pass stops working.", ...(paid ? [`${formatRupees(paidPaise)} goes back to their wallet.`] : [])],
      action: paid ? "Hold to refund" : "Remove",
      hold: paid,
      danger: true,
    };
    if (await confirm(question)) removePerson.mutate(id);
  }

  async function askCancel({ name, takenPaise }: Event) {
    const question = {
      title: `Cancel "${name}"?`,
      details: [
        "All passes and invitations stop working, and the room becomes free. This cannot be undone.",
        ...(takenPaise > 0 ? [`${formatRupees(takenPaise)} goes back to the people who paid.`] : []),
      ],
      action: "Hold to cancel",
      dismiss: "Keep event",
      hold: true,
      danger: true,
    };
    if (await confirm(question)) cancel.mutate();
  }

  const tabs: { id: Tab; label: string }[] = [
    { id: "people", label: `Passes (${event.passes})` },
    { id: "guests", label: `Guests (${event.guestCount})` },
    { id: "helpers", label: `Helpers (${event.helpers.length})` },
    { id: "announcements", label: "Announcements" },
  ];
  const add = tab === "announcements" ? null : tab === "guests" ? { label: "Ask for a guest", open: "guest" as const } : tab === "helpers" ? { label: "Add helpers", open: "helpers" as const } : event.visibility === "private" ? { label: "Add people", open: "people" as const } : null;

  return (
    <section>
      <Link to="/events/mine" className={backLink}>
        <ArrowIcon direction="left" />
        My events
      </Link>
      <div className={`${pageTitle} items-start`}>
        <div className="min-w-0 flex-1 basis-72 text-sm text-ink-soft">
          <div className="mb-1 flex flex-wrap items-center gap-x-3 gap-y-1">
            <h1 className="min-w-0 text-xl font-bold text-ink wrap-break-word">{event.name}</h1>
            <Status event={event} isOver={isOver} />
          </div>
          <div className="xl:flex xl:flex-wrap xl:gap-x-6">
            <p>{formatPlace(event)}</p>
            <p>
              {event.visibility === "private" ? "Private" : `Public · ${event.pricePaise > 0 ? `${formatRupees(event.pricePaise)} per pass` : "Free"}`}
              {event.peoplePerPass > 1 && ` · Up to ${event.peoplePerPass} people per pass`}
            </p>
            {event.phones.length > 0 && (
              <p>
                <Phones phones={event.phones} />
              </p>
            )}
          </div>
          {event.room.reason && !event.cancelled && event.room.state !== "booked" && (
            <p className="text-danger-ink wrap-break-word">
              {roomTexts[event.room.state]}: {event.room.reason}
            </p>
          )}
          {event.room.reason && !event.cancelled && event.room.state === "booked" && (
            <p className="whitespace-pre-line text-ink wrap-break-word">Note about the room: {event.room.reason}</p>
          )}
          {canChange && event.visibility === "public" && !event.passesOpen && (
            <p className="font-medium text-danger-ink">Passes are stopped. Nobody can get a new one.</p>
          )}
          {event.description && <p className="mt-1 line-clamp-3 whitespace-pre-line text-ink wrap-break-word">{event.description}</p>}
        </div>
        {canChange && (
          <div className="flex flex-wrap gap-2 text-sm max-sm:gap-1.5 max-sm:[&>*_svg]:hidden max-sm:[&_a]:px-3 max-sm:[&_button]:px-3">
            {askForRoom && (
              <button type="button" onClick={askForRoom} className={mainButton}>
                <MenuIcon name="room" />
                Request a room
              </button>
            )}
            {event.room.state === "booked" && (
              <Link to={`/check-in/${event.id}`} state={{ fromEvent: true }} className={mainButton}>
                <MenuIcon name="scan" />
                Scan passes
              </Link>
            )}
            {event.visibility === "public" && <ShareButton event={event} />}
            <button type="button" onClick={() => setOpen("event")} className={plainButton}>
              <EditIcon />
              Edit
            </button>
            <MoreMenu
              items={[
                ...(event.visibility === "public"
                  ? [{ label: event.passesOpen ? "Stop passes" : "Start passes", disabled: setPassesOpen.isPending, onPress: () => setPassesOpen.mutate(!event.passesOpen) }]
                  : []),
                ...(hasStarted ? [] : [{ label: "Cancel event", danger: true, disabled: cancel.isPending, onPress: () => askCancel(event) }]),
              ]}
            />
          </div>
        )}
      </div>
      {canChange && <GettingReady event={event} onRoom={askForRoom} onChange={() => setOpen("event")} onHelpers={() => setOpen("helpers")} />}
      <dl className="mb-4 grid grid-cols-3 gap-3">
        <Sum label="Passes out" value={event.passes.toLocaleString("en-IN")} note={event.passLimit === null ? undefined : `of ${event.passLimit.toLocaleString("en-IN")}`} />
        <Sum label="Passes used" value={event.people.filter(({ checkedInAt }) => checkedInAt).length.toLocaleString("en-IN")} />
        <Sum label="Pass sales" value={formatRupees(event.takenPaise)} />
      </dl>
      <div className={panel}>
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-6 border-b border-line px-4 text-sm font-medium">
          <div className="flex min-w-0 gap-2 overflow-x-auto whitespace-nowrap [scrollbar-width:none] sm:gap-4">
            {tabs.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                aria-pressed={tab === id}
                onClick={(press) => {
                  setTab(id);
                  press.currentTarget.scrollIntoView({ block: "nearest", inline: "nearest" }); // it may be partly cut on a phone
                }}
                className={tabLook(tab === id)}
              >
                {label}
              </button>
            ))}
          </div>
          {tab === "announcements" && (
            <button type="button" onClick={() => setOpen("announcement")} className={`${toolbarButton} my-1 h-9`}>
              New announcement
            </button>
          )}
          {canChange && add && (
            <button type="button" onClick={() => setOpen(add.open)} className={`${toolbarButton} my-1 h-9`}>
              {add.label}
            </button>
          )}
        </div>
        <div>
          <Problem error={problem} />
          {tab === "people" && <PassHolders event={event} onRemove={canChange ? askRemovePerson : undefined} isBusy={removePerson.isPending} />}
          {tab === "helpers" && <Helpers helpers={event.helpers} onRemove={canChange ? ({ id }) => removeHelper.mutate(id) : undefined} isBusy={removeHelper.isPending} />}
          {tab === "announcements" && <AnnouncementList eventId={event.id} empty="No announcements yet." />}
          {tab === "guests" && (
            <>
              {event.guests.length === 0 && <p className="p-4 text-ink-soft">No guests yet.</p>}
              <ul className="divide-y divide-line">
                {event.guests.map((guest) => (
                  <li key={guest.id} className="gap-4 px-4 py-3 text-sm sm:flex sm:items-start sm:justify-between">
                    <div className={`${rowTexts} xl:grid-cols-3 xl:items-start`}>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="min-w-0 text-base font-semibold wrap-break-word">{guest.name}</h3>
                        {guest.arrivedAt ? <Badge look="good" label="Arrived" /> : <Badge {...badges[guest.status]} />}
                      </div>
                      <GuestFacts guest={guest}>
                        {guest.rejectionReason && <p className="mt-1 text-danger-ink wrap-break-word">{badges[guest.status].label}: {guest.rejectionReason}</p>}
                        {guest.arrivedAt && <p className="mt-1 text-ink-soft">At the main gate {formatMoment(guest.arrivedAt)}</p>}
                      </GuestFacts>
                    </div>
                    {canChange && !guest.arrivedAt && (
                      <div className="flex shrink-0 items-center gap-2 max-sm:mt-3">
                        {guest.status !== "approved" && (
                          <button type="button" onClick={() => setOpen(guest)} className={toolbarButton}>
                            Edit
                          </button>
                        )}
                        <button type="button" aria-label={`Remove ${guest.name}`} disabled={removeGuest.isPending} onClick={() => askRemoveGuest(guest)} className={deleteButton}>
                          <DeleteIcon />
                        </button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </div>
      {open === "event" && <EventDialog user={user} event={event} onClose={() => setOpen(null)} />}
      {open === "announcement" && <AnnouncementDialog event={event} onClose={() => setOpen(null)} />}
      {open === "room" && <RoomRequest user={user} event={event} onClose={() => setOpen(null)} />}
      {(open === "people" || open === "helpers") && <EmailsDialog eventId={event.id} list={open} onClose={() => setOpen(null)} />}
      {(open === "guest" || (open !== null && typeof open === "object")) && (
        <GuestDialog eventId={event.id} guest={open === "guest" ? undefined : open} onClose={() => setOpen(null)} />
      )}
    </section>
  );
}

function Helpers({ helpers, onRemove, isBusy }: { helpers: EventHelper[]; onRemove?: (helper: EventHelper) => void; isBusy: boolean }) {
  if (helpers.length === 0) return <p className="p-4 text-ink-soft">No helpers yet. Only you can scan passes.</p>;
  return (
    <ul className="divide-y divide-line">
      {helpers.map((helper) => (
        <li key={helper.id} className="flex items-center justify-between gap-4 px-4 py-2 text-sm">
          <div className={`${rowTexts} xl:grid-cols-2`}>
            <p className="font-medium wrap-break-word">{helper.name}</p>
            {helper.name !== helper.email && <p className="text-ink-soft wrap-anywhere">{helper.email}</p>}
          </div>
          {onRemove && (
            <button type="button" aria-label={`Remove ${helper.name}`} disabled={isBusy} onClick={() => onRemove(helper)} className={deleteButton}>
              <DeleteIcon />
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}

function Status({ event: { cancelled, room }, isOver }: { event: Event; isOver: boolean }) {
  if (cancelled) return <Badge look="bad" label="Cancelled" />;
  if (isOver) return <Badge look="quiet" label="Over" />;
  return <Badge look={room.state === "booked" ? "good" : room.state === "waiting" ? "quiet" : "bad"} label={roomTexts[room.state]} />;
}

function Sum({ label, value, note }: { label: string; value: string; note?: string | undefined }) {
  return (
    <div className="rounded-xl border border-line-strong bg-surface px-4 py-3 max-sm:px-3 xl:flex xl:items-baseline xl:justify-between xl:gap-3">
      <dt className="text-sm text-ink-soft max-sm:text-xs">{label}</dt>
      <dd className="text-xl font-bold tabular-nums">
        {value} {note && <span className="text-sm font-normal text-ink-soft">{note}</span>}
      </dd>
    </div>
  );
}

// The same form as on the calendar, with this event chosen.
function RoomRequest({ user, event, onClose }: { user: CurrentUser; event: Event; onClose: () => void }) {
  const venues = useVenues();
  const bookings = useCalendar();
  const rules = useBookingWindow();
  if (!venues.data || !rules.data) return null;
  const problem = !rules.data.accepting ? "Room requests are stopped right now." : Date.parse(rules.data.closesAt) <= Date.now() ? "The booking hours are over." : venues.data.length === 0 ? "No rooms have been added yet." : null;
  if (problem) {
    return (
      <Dialog title="Request a room" onClose={onClose}>
        {(close) => (
          <>
            <p className="mt-3 text-sm">{problem}</p>
            <div className="mt-5 flex justify-end">
              <button type="button" onClick={close} className={plainButton}>
                Close
              </button>
            </div>
          </>
        )}
      </Dialog>
    );
  }
  return (
    <RequestDialog
      user={user}
      event={event}
      venues={venues.data}
      bookings={bookings.data ?? []}
      wanted={null}
      startsAt={notPast(new Date(rules.data.opensAt))}
      times={rules.data}
      onClose={onClose}
      onSent={() => {}}
    />
  );
}
