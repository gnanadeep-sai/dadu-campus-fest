import type { Booking, CurrentUser } from "@fest/shared";
import { type ReactNode, useState } from "react";
import { Navigate, NavLink, useParams } from "react-router";
import { useConfirm } from "../../components/ConfirmDialog";
import { fittedPage, mainButton, pageTitle, panel, panelScroll, toolbarButton } from "../../components/styles";
import { useFlexibleAction, useOwnRequests } from "../../lib/allotment";
import { type BookingList, useBookingAction, useBookings, useBookingWindow } from "../../lib/bookings";
import { formatRange } from "../../lib/time";
import { NoRoomList } from "./NoRoomList";
import { AllotTab } from "./AllotTab";
import { Badge } from "./Badge";
import { FlexibleItem } from "./FlexibleItem";
import { RejectDialog } from "./RejectDialog";

const emptyText: Record<BookingList, string> = {
  mine: "You have not requested a room yet.",
  waiting: "No requests are waiting.",
  decided: "Nothing has been decided yet.",
};

export function BookingsPage({ user }: { user: CurrentUser }) {
  const { tab } = useParams();
  const { canRequestRooms, canApproveBookings } = user.permissions;
  // An admin chooses one kind of request for the whole fest, and only switches when none are waiting.
  const rules = useBookingWindow();
  if (!rules.data) {
    return rules.isError ? <p role="alert">Could not load the bookings. Please refresh the page.</p> : <p role="status">Loading…</p>;
  }
  const { flexible } = rules.data;
  const tabs: { list: BookingList | "allot" | "no-room"; label: string }[] = [
    ...(canApproveBookings && flexible ? [{ list: "allot" as const, label: "Allot rooms" }] : []),
    ...(canApproveBookings && !flexible ? [{ list: "waiting" as const, label: "Requests" }] : []),
    ...(canRequestRooms ? [{ list: "mine" as const, label: "My bookings" }] : []),
    ...(canApproveBookings ? [{ list: "decided" as const, label: "Decided" }, { list: "no-room" as const, label: "No room yet" }] : []),
  ];
  const open = tabs.find(({ list }) => list === tab);
  if (!open) return <Navigate to={`/bookings/${tabs[0]?.list ?? ""}`} replace />;

  return (
    <section data-own-scroll className={fittedPage}>
      <div className={pageTitle}>
        <h1 className="text-xl font-bold">Bookings</h1>
      </div>
      <div className={`${panel} md:flex md:flex-1`}>
        <nav aria-label="Booking lists" className="flex shrink-0 gap-6 overflow-x-auto border-b border-line px-4 text-sm font-medium">
          {tabs.map(({ list, label }) => (
            <NavLink
              key={list}
              to={`/bookings/${list}`}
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
        {/* The key starts each list afresh, so a message from one does not stay on another */}
        {open.list === "allot" ? <AllotTab userId={user.id} /> : open.list === "no-room" ? <NoRoomList /> : <BookingItems key={open.list} list={open.list} userId={user.id} />}
      </div>
    </section>
  );
}

function BookingItems({ list, userId }: { list: BookingList; userId: string }) {
  const bookings = useBookings(list);
  const flexible = useOwnRequests(list === "mine");
  const action = useBookingAction();
  const flexibleAction = useFlexibleAction();
  const confirm = useConfirm();
  const [rejecting, setRejecting] = useState<Booking | null>(null);

  async function cancel(booking: Booking) {
    const question = {
      title: `Cancel "${booking.purpose}"?`,
      details: [`${booking.venue.name}, ${formatRange(booking.startsAt, booking.endsAt)}`, "The time becomes free for others.", "Your event stays, and people see its room as to be announced."],
      action: "Cancel booking",
      dismiss: "Keep booking",
      danger: true,
    };
    if (await confirm(question)) action.mutate({ id: booking.id, type: "cancel" });
  }

  async function withdraw(id: string, purpose: string) {
    const question = {
      title: `Cancel "${purpose}"?`,
      details: ["Your event stays, and you can ask for another room."],
      action: "Cancel request",
      dismiss: "Keep request",
      danger: true,
    };
    if (await confirm(question)) flexibleAction.mutate({ id, type: "withdraw" });
  }

  const isPending = bookings.isPending || (list === "mine" && flexible.isPending);
  const isError = bookings.isError || flexible.isError;
  if (isPending) {
    return (
      <p role="status" className="p-4">
        Loading…
      </p>
    );
  }
  if (isError) {
    return (
      <div role="alert" className="p-4">
        <p>Could not load the bookings.</p>
        <button type="button" onClick={() => {
            bookings.refetch();
            if (list === "mine") flexible.refetch();
          }} className={`${mainButton} mt-3`}>
          Try again
        </button>
      </div>
    );
  }
  const own = flexible.data ?? [];
  const problem = action.error ?? flexibleAction.error;
  return (
    <div className={panelScroll}>
      {problem && (
        <p role="alert" className="border-b border-line bg-danger-tint px-4 py-3 text-sm text-danger-ink">
          {problem.message}
        </p>
      )}
      {bookings.data?.length === 0 && own.length === 0 && <p className="p-4 text-ink-soft">{emptyText[list]}</p>}
      <ul className="divide-y divide-line">
        {own.map((request) => (
          <FlexibleItem key={request.id} request={request} showRequester={false}>
            {request.status === "waiting" && (
              <button
                type="button"
                disabled={flexibleAction.isPending}
                onClick={() => withdraw(request.id, request.purpose)}
                className={toolbarButton}
              >
                Cancel request
              </button>
            )}
          </FlexibleItem>
        ))}
        {bookings.data?.map((booking) => (
          <BookingItem key={booking.id} booking={booking} showRequester={list !== "mine"}>
            {list === "mine" && canCancel(booking) && (
              <button type="button" disabled={action.isPending} onClick={() => cancel(booking)} className={toolbarButton}>
                Cancel booking
              </button>
            )}
            {list === "waiting" &&
              (booking.requestedBy.id === userId ? (
                <p className="text-ink-soft">Someone else has to decide your own request.</p>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={action.isPending || booking.clashes}
                    onClick={() => action.mutate({ id: booking.id, type: "approve" })}
                    className="h-10 rounded-md bg-brand px-3 font-semibold text-white hover:bg-brand-hover disabled:opacity-50"
                  >
                    Approve
                  </button>
                  <button type="button" disabled={action.isPending} onClick={() => setRejecting(booking)} className={toolbarButton}>
                    Reject
                  </button>
                </>
              ))}
          </BookingItem>
        ))}
      </ul>
      {rejecting && (
        <RejectDialog
          purpose={rejecting.purpose}
          requester={rejecting.requestedBy.name}
          onClose={() => setRejecting(null)}
          onReject={(reason) => action.mutate({ id: rejecting.id, type: "reject", reason })}
        />
      )}
    </div>
  );
}

const hasStarted = (booking: Booking) => Date.parse(booking.startsAt) <= Date.now();
const canCancel = (booking: Booking) =>
  (booking.status === "pending" || booking.status === "approved") && !hasStarted(booking);

interface BookingItemProps {
  booking: Booking;
  showRequester: boolean;
  children: ReactNode; // the buttons
}

function BookingItem({ booking, showRequester, children }: BookingItemProps) {
  const { venue, requestedBy, purpose, headcount, requirements, startsAt, endsAt, status } = booking;
  return (
    <li className="p-4 text-sm">
      <div className="flex items-start justify-between gap-3">
        <h2 className="min-w-0 text-base font-semibold wrap-break-word">{purpose}</h2>
        <StatusBadge booking={booking} />
      </div>
      <p className="mt-1">
        {venue.name} ({venue.capacity.toLocaleString("en-IN")} pax) · {formatRange(startsAt, endsAt)}
      </p>
      <p className="mt-1 text-ink-soft wrap-break-word">
        {showRequester && `${requestedBy.name} · `}
        {headcount.toLocaleString("en-IN")} {headcount === 1 ? "person" : "people"}
      </p>
      {requirements && <p className="mt-1 whitespace-pre-line text-ink-soft wrap-break-word">Needs: {requirements}</p>}
      {booking.decidedBy && (status === "approved" || status === "rejected") && (
        <p className="mt-1 text-ink-soft wrap-break-word">
          {status === "approved" ? "Approved" : "Rejected"} by {booking.decidedBy}
          {booking.rejectionReason && `: ${booking.rejectionReason}`}
        </p>
      )}
      {booking.cancellationReason && (
        <p className="mt-1 text-danger-ink wrap-break-word">Cancelled by an admin: {booking.cancellationReason}</p>
      )}
      {status === "pending" && booking.clashes && (
        <p className="mt-1 text-danger-ink">The room is already booked or blocked for part of this time.</p>
      )}
      <div className="mt-3 flex flex-wrap gap-2 empty:hidden">{children}</div>
    </li>
  );
}

const badges = {
  pending: { label: "Waiting", look: "quiet" },
  approved: { label: "Approved", look: "good" },
  rejected: { label: "Rejected", look: "bad" },
  cancelled: { label: "Cancelled", look: "quiet" },
  blocked: { label: "Blocked", look: "quiet" },
} as const;

function StatusBadge({ booking }: { booking: Booking }) {
  const { label, look } = badges[booking.status];
  return <Badge look={look} label={booking.status === "pending" && hasStarted(booking) ? "Not decided in time" : label} />;
}
