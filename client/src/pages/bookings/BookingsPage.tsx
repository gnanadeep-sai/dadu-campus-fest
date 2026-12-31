import type { Booking, CurrentUser } from "@fest/shared";
import { type ReactNode, useState } from "react";
import { Navigate, useParams } from "react-router";
import { useConfirm } from "../../components/ConfirmDialog";
import { Loading } from "../../components/Loading";
import { Problem } from "../../components/Problem";
import { fittedPage, mainButton, pageTitle, panel, panelScroll, toolbarButton } from "../../components/styles";
import { SectionTabs } from "../../components/Tabs";
import { useFlexibleAction, useMoveBooking, useOwnRequests } from "../../lib/allotment";
import { type BookingAction, type BookingList, useBookingAction, useBookings, useBookingWindow } from "../../lib/bookings";
import { formatRange } from "../../lib/time";
import { NoRoomList } from "./NoRoomList";
import { AllotTab } from "./AllotTab";
import { Badge } from "./Badge";
import { FlexibleItem } from "./FlexibleItem";
import { NoteDialog } from "./NoteDialog";
import { MoveDialog } from "./MoveDialog";
import { ReasonDialog } from "./ReasonDialog";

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
  if (!rules.data) return <Loading what="the bookings" failed={rules.isError} onRetry={rules.refetch} />;
  const { flexible } = rules.data;
  const tabs = [...(canApproveBookings ? ["requests", "decided", "no-room"] : []), ...(canRequestRooms ? ["mine"] : [])];
  if (!tab || !tabs.includes(tab)) return <Navigate to={`/bookings/${tabs[0] ?? ""}`} replace />;
  const list: BookingList = tab === "requests" ? "waiting" : tab === "decided" ? "decided" : "mine";

  return (
    <section data-own-scroll className={fittedPage}>
      <div className={pageTitle}>
        <h1 className="text-xl font-bold">Room booking</h1>
        <SectionTabs user={user} of="bookings" />
      </div>
      <div className={`${panel} md:flex`}>
        {/* The key starts each list afresh, so a message from one does not stay on another */}
        {tab === "requests" && flexible ? <AllotTab userId={user.id} /> : tab === "no-room" ? <NoRoomList /> : <BookingItems key={list} list={list} userId={user.id} />}
      </div>
    </section>
  );
}

function BookingItems({ list, userId }: { list: BookingList; userId: string }) {
  const bookings = useBookings(list);
  const flexible = useOwnRequests(list === "mine");
  const action = useBookingAction();
  const flexibleAction = useFlexibleAction();
  const move = useMoveBooking();
  const confirm = useConfirm();
  const [rejecting, setRejecting] = useState<Booking | null>(null); // or deleting, in the decided list
  const [approving, setApproving] = useState<Booking | null>(null); // with a note
  const [moving, setMoving] = useState<Booking | null>(null);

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

  const isDoing = (type: BookingAction["type"], id: string) => action.isPending && action.variables.type === type && action.variables.id === id;
  const isPending = bookings.isPending || (list === "mine" && flexible.isPending);
  const isError = bookings.isError || flexible.isError;
  if (isPending || isError) {
    const retry = () => {
      bookings.refetch();
      if (list === "mine") flexible.refetch();
    };
    return <Loading what="the bookings" failed={isError} onRetry={retry} inPanel />;
  }
  const own = flexible.data ?? [];
  const problem = action.error ?? flexibleAction.error ?? move.error;
  return (
    <div className={panelScroll}>
      <Problem error={problem} />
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
                {flexibleAction.isPending && flexibleAction.variables.id === request.id ? "Cancelling…" : "Cancel request"}
              </button>
            )}
          </FlexibleItem>
        ))}
        {bookings.data?.map((booking) => (
          <BookingItem key={booking.id} booking={booking} showRequester={list !== "mine"}>
            {list === "mine" && canCancel(booking) && (
              <button type="button" disabled={action.isPending} onClick={() => cancel(booking)} className={toolbarButton}>
                {isDoing("cancel", booking.id) ? "Cancelling…" : "Cancel booking"}
              </button>
            )}
            {list === "decided" && booking.status === "approved" && canCancel(booking) && booking.requestedBy.id !== userId && (
              <>
                {booking.flexible && (
                  <button type="button" disabled={move.isPending} onClick={() => setMoving(booking)} className={toolbarButton}>
                    Edit
                  </button>
                )}
                <button type="button" disabled={action.isPending} onClick={() => setRejecting(booking)} className={toolbarButton}>
                  {isDoing("delete", booking.id) ? "Deleting…" : "Delete"}
                </button>
              </>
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
                    className={mainButton}
                  >
                    {isDoing("approve", booking.id) ? "Approving…" : "Approve"}
                  </button>
                  <button type="button" disabled={action.isPending || booking.clashes} onClick={() => setApproving(booking)} className={toolbarButton}>
                    Approve with note
                  </button>
                  <button type="button" disabled={action.isPending} onClick={() => setRejecting(booking)} className={toolbarButton}>
                    {isDoing("reject", booking.id) ? "Rejecting…" : "Reject"}
                  </button>
                </>
              ))}
          </BookingItem>
        ))}
      </ul>
      {rejecting && (
        <ReasonDialog
          action={list === "decided" ? "Delete" : "Reject"}
          purpose={rejecting.purpose}
          requester={rejecting.requestedBy.name}
          onClose={() => setRejecting(null)}
          onAgree={(reason) => action.mutate({ id: rejecting.id, type: list === "decided" ? "delete" : "reject", reason })}
        />
      )}
      {approving && (
        <NoteDialog
          purpose={approving.purpose}
          requester={approving.requestedBy.name}
          onClose={() => setApproving(null)}
          onApprove={(note) => action.mutate({ id: approving.id, type: "approve", note })}
        />
      )}
      {moving && (
        <MoveDialog
          booking={moving}
          onClose={() => setMoving(null)}
          onSave={({ venue, startsAt, endsAt }) => move.mutate({ id: moving.id, venueId: venue.id, startsAt, endsAt })}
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
    // On a computer the parts are columns, so many requests can be compared
    <li className="gap-x-6 px-4 py-3 text-sm lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,5fr)_minmax(0,5fr)_auto]">
      <div className="min-w-0">
        <h2 className="text-base font-semibold wrap-break-word">{purpose}</h2>
        <p className="text-ink-soft wrap-break-word">
          {showRequester && `${requestedBy.name} · `}
          {headcount.toLocaleString("en-IN")} {headcount === 1 ? "person" : "people"}
        </p>
        {requirements && <p className="mt-1 whitespace-pre-line text-ink-soft wrap-break-word">Needs: {requirements}</p>}
      </div>
      <div className="min-w-0 max-lg:mt-1">
        <p>
          {venue.name} ({venue.capacity.toLocaleString("en-IN")} people)
        </p>
        <p className="text-ink-soft">{formatRange(startsAt, endsAt)}</p>
        {status === "pending" && booking.clashes && (
          <p className="mt-1 text-danger-ink">The room is already booked or blocked for part of this time.</p>
        )}
      </div>
      <div className="min-w-0 max-lg:mt-2">
        <div className="flex">
          <StatusBadge booking={booking} />
        </div>
        {booking.decidedBy && (status === "approved" || status === "rejected") && (
          <p className="mt-1 text-ink-soft wrap-break-word">
            By {booking.decidedBy}
            {booking.rejectionReason && `: ${booking.rejectionReason}`}
          </p>
        )}
        {status === "approved" && booking.approvalNote && <p className="mt-1 whitespace-pre-line wrap-break-word">Note: {booking.approvalNote}</p>}
        {booking.cancellationReason && (
          <p className="mt-1 text-danger-ink wrap-break-word">Reason: {booking.cancellationReason}</p>
        )}
      </div>
      {/* As wide with one button, two or none, so the columns line up from row to row */}
      <div className="flex flex-wrap items-start gap-2 max-lg:mt-3 max-lg:empty:hidden lg:max-w-80 lg:min-w-37 lg:justify-end">{children}</div>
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
