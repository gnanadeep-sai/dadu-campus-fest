import { type GuestRequest, LINES_PER_PAGE } from "@fest/shared";
import { type ReactNode, useState } from "react";
import { Navigate, NavLink, useParams } from "react-router";
import { useConfirm } from "../../components/ConfirmDialog";
import { Pager } from "../../components/Pager";
import { Phones } from "../../components/Phones";
import { fittedPage, mainButton, pageTitle, panel, panelScroll, toolbarButton } from "../../components/styles";
import { usePages } from "../../components/usePages";
import { guestLink, useApproveGuest, useGuests, useRejectGuest, useSendPass } from "../../lib/guests";
import { formatDay, formatTime } from "../../lib/time";
import { Badge } from "../bookings/Badge";
import { RejectDialog } from "../bookings/RejectDialog";
import { GuestFacts } from "./GuestFacts";

const lists = [
  { list: "waiting", label: "Requests", empty: "No guests are waiting for an answer." },
  { list: "decided", label: "Decided", empty: "Nothing has been decided yet." },
] as const;

// For admins: whom clubs want to bring to the campus.
export function GuestsPage() {
  const { tab = "waiting" } = useParams();
  const open = lists.find(({ list }) => list === tab);
  if (!open) return <Navigate to="/guests" replace />;
  return (
    <section data-own-scroll className={fittedPage}>
      <div className={pageTitle}>
        <h1 className="text-xl font-bold">Guests</h1>
      </div>
      <div className={`${panel} md:flex md:flex-1`}>
        <nav aria-label="Guest lists" className="flex shrink-0 gap-6 border-b border-line px-4 text-sm font-medium">
          {lists.map(({ list, label }) => (
            <NavLink
              key={list}
              to={list === "waiting" ? "/guests" : `/guests/${list}`}
              end
              className={({ isActive }) =>
                `flex h-11 items-center border-b-2 -outline-offset-2 ${isActive ? "border-brand-ink text-brand-ink" : "border-transparent text-ink-soft hover:text-ink"}`
              }
            >
              {label}
            </NavLink>
          ))}
        </nav>
        {/* The key starts each list afresh, on its first page and without a message from the other */}
        <GuestRequests key={open.list} {...open} />
      </div>
    </section>
  );
}

function GuestRequests({ list, empty }: (typeof lists)[number]) {
  const { page, openPage, top, rows } = usePages();
  const { data, isError, refetch } = useGuests(list, page);
  const approve = useApproveGuest();
  const reject = useRejectGuest();
  const send = useSendPass();
  const confirm = useConfirm();
  const [rejecting, setRejecting] = useState<GuestRequest | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  async function askApprove(guest: GuestRequest) {
    const question = { title: `Approve ${guest.name}?`, details: [`A QR for the main gate is emailed to ${guest.email}.`], action: "Approve" };
    if (!(await confirm(question))) return;
    setNote(null);
    approve.mutate(guest, {
      onSuccess: ({ emailProblem }) => setNote(`${guest.name} is approved. ${emailProblem ? `${emailProblem}. You can copy their link under Decided.` : "Their QR is on its way by email."}`),
    });
  }

  function sendAgain(guest: GuestRequest) {
    setNote(null);
    send.mutate(guest, { onSuccess: ({ emailProblem }) => setNote(emailProblem ? `${emailProblem}.` : `The QR was sent to ${guest.email}.`) });
  }

  async function copy({ id, name, code }: GuestRequest) {
    if (!code) return;
    try {
      await navigator.clipboard.writeText(guestLink(code));
      setCopied(id);
    } catch {
      setNote(`The browser did not allow copying. The link for ${name} is ${guestLink(code)}`);
    }
  }

  if (!data) {
    return isError ? (
      <div role="alert" className="p-4">
        <p>Could not load the guests.</p>
        <button type="button" onClick={() => refetch()} className={`${mainButton} mt-3`}>
          Try again
        </button>
      </div>
    ) : (
      <p role="status" className="p-4">
        Loading…
      </p>
    );
  }
  const problem = approve.error ?? reject.error ?? send.error;
  const busy = approve.isPending || reject.isPending;
  return (
    <>
      {(problem || note) && (
        <p role={problem ? "alert" : "status"} className={`shrink-0 border-b border-line px-4 py-3 text-sm wrap-anywhere ${problem ? "bg-danger-tint text-danger-ink" : "bg-brand-tint text-brand-ink"}`}>
          {problem?.message ?? note}
        </p>
      )}
      <div ref={top} className="scroll-mt-4" />
      <div ref={rows} className={panelScroll}>
        {data.total === 0 && <p className="p-4 text-ink-soft">{empty}</p>}
        <ul className="divide-y divide-line">
          {data.guests.map((guest) => (
            <GuestItem key={guest.id} guest={guest}>
              {guest.status === "waiting" ? (
                <>
                  <button type="button" disabled={busy} onClick={() => setRejecting(guest)} className={toolbarButton}>
                    Reject
                  </button>
                  <button type="button" disabled={busy} onClick={() => askApprove(guest)} className={`${mainButton} h-10 py-0`}>
                    Approve
                  </button>
                </>
              ) : (
                guest.status === "approved" &&
                !guest.arrivedAt && (
                  <>
                    <button type="button" onClick={() => copy(guest)} className={toolbarButton}>
                      {copied === guest.id ? "Copied" : "Copy link"}
                    </button>
                    <button type="button" disabled={send.isPending} onClick={() => sendAgain(guest)} className={toolbarButton}>
                      {send.isPending && send.variables.id === guest.id ? "Sending…" : guest.emailed ? "Email again" : "Email QR"}
                    </button>
                  </>
                )
              )}
            </GuestItem>
          ))}
        </ul>
      </div>
      {data.pages > 1 && (
        <div className="flex shrink-0 justify-end border-t border-line px-3 py-1.5 text-sm">
          <Pager page={data.page} pages={data.pages} total={data.total} perPage={LINES_PER_PAGE} onPage={openPage} />
        </div>
      )}
      {rejecting && (
        <RejectDialog
          purpose={rejecting.name}
          requester={rejecting.club}
          onClose={() => setRejecting(null)}
          onReject={(reason) => {
            setNote(null);
            reject.mutate({ guest: rejecting, reason });
          }}
        />
      )}
    </>
  );
}

function GuestItem({ guest, children }: { guest: GuestRequest; children: ReactNode }) {
  return (
    <li className="gap-6 px-4 py-3 text-sm sm:flex sm:items-start sm:justify-between">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="min-w-0 text-base font-semibold wrap-break-word">{guest.name}</h2>
          {guest.arrivedAt ? (
            <Badge look="good" label="Arrived" />
          ) : guest.status === "approved" ? (
            <Badge look="good" label={guest.emailed ? "Approved, emailed" : "Approved, not emailed"} />
          ) : (
            guest.status === "rejected" && <Badge look="bad" label="Rejected" />
          )}
        </div>
        <p className="text-ink-soft wrap-break-word">
          {guest.event} · {guest.club}
          {guest.phones.length > 0 && (
            <>
              {" · "}
              <Phones phones={guest.phones} />
            </>
          )}
        </p>
        <GuestFacts guest={guest} />
        {guest.rejectionReason && <p className="mt-1 text-danger-ink wrap-break-word">Rejected: {guest.rejectionReason}</p>}
        <p className="mt-1 text-xs text-ink-soft">
          {guest.arrivedAt ? `Arrived ${formatDay(guest.arrivedAt)}, ${formatTime(guest.arrivedAt)}` : `Asked ${formatDay(guest.askedAt)}, ${formatTime(guest.askedAt)}`}
        </p>
      </div>
      <div className="flex shrink-0 gap-2 max-sm:mt-3">{children}</div>
    </li>
  );
}
