import { type CurrentUser, type EventHelper, type EventPage as Event, formatRupees, type Guest, type PassHolder } from "@fest/shared";
import { useState } from "react";
import { Link, useParams } from "react-router";
import { useConfirm } from "../../components/ConfirmDialog";
import { Dialog } from "../../components/Dialog";
import { ArrowIcon, DeleteIcon } from "../../components/icons";
import { Phones } from "../../components/Phones";
import { deleteButton, fittedPage, mainButton, pageTitle, panel, panelScroll, plainButton, toolbarButton } from "../../components/styles";
import { useBookingWindow, useCalendar } from "../../lib/bookings";
import { useCancelEvent, useEvent, useRemoveFrom, useSetPassesOpen } from "../../lib/events";
import { useRemoveGuest } from "../../lib/guests";
import { formatDay, formatPlace, formatTime, notPast } from "../../lib/time";
import { useVenues } from "../../lib/venues";
import { Badge } from "../bookings/Badge";
import { GuestFacts } from "../guests/GuestFacts";
import { RequestDialog } from "../venues/RequestDialog";
import { AnnouncementDialog } from "../announcements/AnnouncementDialog";
import { AnnouncementList } from "../announcements/AnnouncementList";
import { EmailsDialog } from "./EmailsDialog";
import { EventDialog } from "./EventDialog";
import { GuestDialog } from "./GuestDialog";
import { isNotFound } from "../../lib/api";
import { NotFoundPage } from "../NotFoundPage";
import { roomTexts } from "./roomTexts";

const badges = {
  waiting: { label: "Waiting for an admin", look: "quiet" },
  approved: { label: "Approved", look: "good" },
  rejected: { label: "Rejected", look: "bad" },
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
    return isError ? (
      <div role="alert">
        <p>{error.message}</p>
        <button type="button" onClick={() => refetch()} className={`${mainButton} mt-3`}>
          Try again
        </button>
      </div>
    ) : (
      <p role="status">Loading…</p>
    );
  }
  const isOver = event.endsAt !== null && Date.parse(event.endsAt) <= Date.now();
  const hasStarted = event.startsAt !== null && Date.parse(event.startsAt) <= Date.now();
  const canChange = !event.cancelled && !isOver;
  const needsRoom = canChange && event.room.state !== "booked" && event.room.state !== "waiting";
  const problem = removeGuest.error ?? removePerson.error ?? removeHelper.error ?? cancel.error ?? setPassesOpen.error;

  async function askRemoveGuest(guest: Guest) {
    const question = {
      title: `Remove ${guest.name}?`,
      details: [guest.status === "approved" ? "They are taken off the list and their QR stops working." : "The request is taken back."],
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
    { id: "people", label: `Passes (${event.passes}${event.passLimit === null ? "" : ` of ${event.passLimit}`})` },
    { id: "guests", label: `Guests (${event.guestCount})` },
    { id: "helpers", label: `Helpers (${event.helpers.length})` },
    { id: "announcements", label: "Announcements" },
  ];
  const add = tab === "announcements" ? null : tab === "guests" ? { label: "Ask for a guest", open: "guest" as const } : tab === "helpers" ? { label: "Add helpers", open: "helpers" as const } : event.visibility === "private" ? { label: "Add people", open: "people" as const } : null;

  return (
    <section data-own-scroll className={fittedPage}>
      <Link to="/events/mine" className="mb-2 flex w-fit items-center gap-1 text-sm font-medium text-brand-ink hover:underline">
        <ArrowIcon direction="left" />
        My events
      </Link>
      <div className={`${pageTitle} flex-wrap items-start`}>
        <div className="min-w-0 flex-1 basis-72 text-sm text-ink-soft">
          <h1 className="text-xl font-bold text-ink wrap-break-word">{event.name}</h1>
          <p>{formatPlace(event)}</p>
          {event.room.state !== "booked" && !event.cancelled && (
            <p className={event.room.reason || event.room.state === "late" ? "text-danger-ink wrap-break-word" : "font-medium text-ink"}>
              {roomTexts[event.room.state]}
              {event.room.reason && `: ${event.room.reason}`}
            </p>
          )}
          <p>
            {event.visibility === "private" ? "Private" : `Public · ${event.pricePaise > 0 ? `${formatRupees(event.pricePaise)} per pass` : "Free"}`}
            {event.peoplePerPass > 1 && ` · Up to ${event.peoplePerPass} people per pass`}
            {event.takenPaise > 0 && ` · ${formatRupees(event.takenPaise)} taken`}
          </p>
          {canChange && event.visibility === "public" && !event.passesOpen && (
            <p className="font-medium text-danger-ink">Passes are stopped. Nobody can get a new one.</p>
          )}
          <p>{event.phones.length > 0 ? <>Contact: <Phones phones={event.phones} /></> : "No contact number"}</p>
          {event.description ? (
            <p className="mt-1 line-clamp-3 whitespace-pre-line text-ink wrap-break-word">{event.description}</p>
          ) : (
            canChange && (
              <button type="button" onClick={() => setOpen("event")} className="font-medium text-brand-ink hover:underline">
                Add a description
              </button>
            )
          )}
        </div>
        {event.cancelled ? (
          <Badge look="bad" label="Cancelled" />
        ) : (
          canChange && (
            <div className="flex flex-wrap gap-2 text-sm">
              {needsRoom && user.permissions.canRequestRooms && (
                <button type="button" onClick={() => setOpen("room")} className={mainButton}>
                  Request a room
                </button>
              )}
              {event.room.state === "booked" && (
                <Link to={`/check-in/${event.id}`} className={mainButton}>
                  Scan passes
                </Link>
              )}
              <button type="button" onClick={() => setOpen("event")} className={plainButton}>
                Change
              </button>
              {event.visibility === "public" && (
                <button type="button" disabled={setPassesOpen.isPending} onClick={() => setPassesOpen.mutate(!event.passesOpen)} className={plainButton}>
                  {event.passesOpen ? "Stop passes" : "Start passes"}
                </button>
              )}
              {!hasStarted && (
                <button type="button" disabled={cancel.isPending} onClick={() => askCancel(event)} className={plainButton}>
                  Cancel event
                </button>
              )}
            </div>
          )
        )}
      </div>
      <div className={`${panel} md:flex md:flex-1`}>
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-6 border-b border-line px-4 text-sm font-medium">
          <div className="flex min-w-0 gap-6 overflow-x-auto whitespace-nowrap [scrollbar-width:none]">
            {tabs.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                aria-pressed={tab === id}
                onClick={() => setTab(id)}
                className={`flex h-12 items-center border-b-2 -outline-offset-2 ${tab === id ? "border-brand-ink text-brand-ink" : "border-transparent text-ink-soft hover:text-ink"}`}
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
        <div className={panelScroll}>
          {problem && (
            <p role="alert" className="border-b border-line bg-danger-tint px-4 py-3 text-sm text-danger-ink">
              {problem.message}
            </p>
          )}
          {tab === "people" && <People event={event} onRemove={canChange ? askRemovePerson : undefined} isBusy={removePerson.isPending} />}
          {tab === "helpers" && <Helpers helpers={event.helpers} onRemove={canChange ? ({ id }) => removeHelper.mutate(id) : undefined} isBusy={removeHelper.isPending} />}
          {tab === "announcements" && <AnnouncementList eventId={event.id} empty="Nothing yet. Tell everyone with a pass about a change, or what to bring." />}
          {tab === "guests" && (
            <>
              {event.guests.length === 0 && <p className="p-4 text-ink-soft">No guests yet. Ask for a guest or performer from outside, and an admin decides.</p>}
              <ul className="divide-y divide-line">
                {event.guests.map((guest) => (
                  <li key={guest.id} className="gap-4 px-4 py-3 text-sm sm:flex sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="min-w-0 text-base font-semibold wrap-break-word">{guest.name}</h3>
                        {guest.arrivedAt ? <Badge look="good" label="Arrived" /> : <Badge {...badges[guest.status]} />}
                      </div>
                      <GuestFacts guest={guest} />
                      {guest.rejectionReason && <p className="mt-1 text-danger-ink wrap-break-word">Rejected: {guest.rejectionReason}</p>}
                      {guest.arrivedAt && (
                        <p className="mt-1 text-ink-soft">
                          At the main gate {formatDay(guest.arrivedAt)}, {formatTime(guest.arrivedAt)}
                        </p>
                      )}
                    </div>
                    {canChange && !guest.arrivedAt && (
                      <div className="flex shrink-0 items-center gap-2 max-sm:mt-3">
                        {guest.status !== "approved" && (
                          <button type="button" onClick={() => setOpen(guest)} className={toolbarButton}>
                            Change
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
      {open === "room" && <RoomRequest eventId={event.id} onClose={() => setOpen(null)} />}
      {(open === "people" || open === "helpers") && <EmailsDialog eventId={event.id} list={open} onClose={() => setOpen(null)} />}
      {(open === "guest" || (open !== null && typeof open === "object")) && (
        <GuestDialog eventId={event.id} guest={open === "guest" ? undefined : open} onClose={() => setOpen(null)} />
      )}
    </section>
  );
}

function People({ event, onRemove, isBusy }: { event: Event; onRemove?: (person: PassHolder) => void; isBusy: boolean }) {
  if (event.people.length === 0) {
    return <p className="p-4 text-ink-soft">{event.visibility === "private" ? "Nobody has been added yet." : "Nobody has a pass yet."}</p>;
  }
  return (
    <ul className="divide-y divide-line">
      {event.people.map((person) => (
        <li key={person.id} className="gap-4 px-4 py-2 text-sm sm:flex sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="font-medium wrap-break-word">{person.name}</p>
            {person.name !== person.email && <p className="text-ink-soft wrap-anywhere">{person.email}</p>}
          </div>
          <div className="flex min-h-10 shrink-0 items-center gap-3 text-ink-soft tabular-nums max-sm:justify-between">
            <span>
              {[person.people > 1 && `Up to ${person.people} people`, person.paidPaise > 0 && (event.cancelled ? "Refunded" : `Paid ${formatRupees(person.paidPaise)}`)].filter(Boolean).join(" · ")}
            </span>
            {person.checkedInAt ? (
              <Badge look="good" label="Let in" />
            ) : (
              onRemove &&
              (person.paidPaise > 0 ? (
                <button type="button" aria-label={`Refund ${person.name}`} disabled={isBusy} onClick={() => onRemove(person)} className={`${toolbarButton} text-ink`}>
                  Refund
                </button>
              ) : (
                <button type="button" aria-label={`Remove ${person.name}`} disabled={isBusy} onClick={() => onRemove(person)} className={deleteButton}>
                  <DeleteIcon />
                </button>
              ))
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

function Helpers({ helpers, onRemove, isBusy }: { helpers: EventHelper[]; onRemove?: (helper: EventHelper) => void; isBusy: boolean }) {
  if (helpers.length === 0) return <p className="p-4 text-ink-soft">Only you can scan passes for this event. Add people who help at the gate.</p>;
  return (
    <ul className="divide-y divide-line">
      {helpers.map((helper) => (
        <li key={helper.id} className="flex items-center justify-between gap-4 px-4 py-2 text-sm">
          <div className="min-w-0">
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

// The same form as on the Venues page, with this event chosen.
function RoomRequest({ eventId, onClose }: { eventId: string; onClose: () => void }) {
  const venues = useVenues();
  const bookings = useCalendar();
  const rules = useBookingWindow();
  if (!venues.data || !rules.data) return null;
  const problem = !rules.data.accepting ? "Room requests are stopped right now." : Date.parse(rules.data.closesAt) <= Date.now() ? "The booking hours are over." : venues.data.length === 0 ? "No venues have been added yet." : null;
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
      eventId={eventId}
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
