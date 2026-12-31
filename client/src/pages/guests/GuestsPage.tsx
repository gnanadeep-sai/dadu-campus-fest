import { type CurrentUser, type GuestRequest, LINES_PER_PAGE } from "@fest/shared";
import { type ReactNode, useState } from "react";
import { Navigate, useParams } from "react-router";
import { useConfirm } from "../../components/ConfirmDialog";
import { Loading } from "../../components/Loading";
import { Pager } from "../../components/Pager";
import { Phones } from "../../components/Phones";
import { fittedPage, mainButton, pageTitle, panel, panelScroll, rowTexts, toolbarButton } from "../../components/styles";
import { LinkTabs, SectionTabs } from "../../components/Tabs";
import { usePages } from "../../components/usePages";
import { guestLink, useApproveGuest, useGuests, useRejectGuest, useRevokeGuest, useSendPass } from "../../lib/guests";
import { formatMoment } from "../../lib/time";
import { Badge } from "../bookings/Badge";
import { ReasonDialog } from "../bookings/ReasonDialog";
import { GuestFacts } from "./GuestFacts";

const lists = [
  { list: "waiting", label: "Requests", empty: "No guests are waiting for an answer." },
  { list: "decided", label: "Decided", empty: "Nothing has been decided yet." },
] as const;

// For admins: whom clubs want to bring to the campus.
export function GuestsPage({ user }: { user: CurrentUser }) {
  const { tab = "waiting" } = useParams();
  const open = lists.find(({ list }) => list === tab);
  if (!open) return <Navigate to="/guests" replace />;
  return (
    <section data-own-scroll className={fittedPage}>
      <div className={pageTitle}>
        <h1 className="text-xl font-bold">Main gate</h1>
        <SectionTabs user={user} of="guests" />
      </div>
      <div className={`${panel} md:flex`}>
        <LinkTabs inPanel label="Guest lists" tabs={lists.map(({ list, label }) => ({ to: list === "waiting" ? "/guests" : `/guests/${list}`, label, end: true }))} />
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
  const revoke = useRevokeGuest();
  const send = useSendPass();
  const confirm = useConfirm();
  const [rejecting, setRejecting] = useState<GuestRequest | null>(null); // or revoking, once approved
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
    return <Loading what="the guests" failed={isError} onRetry={refetch} inPanel />;
  }
  const problem = approve.error ?? reject.error ?? revoke.error ?? send.error;
  const busy = approve.isPending || reject.isPending || revoke.isPending;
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
                    {reject.isPending && reject.variables.guest.id === guest.id ? "Rejecting…" : "Reject"}
                  </button>
                  <button type="button" disabled={busy} onClick={() => askApprove(guest)} className={`${mainButton} h-10 py-0`}>
                    {approve.isPending && approve.variables.id === guest.id ? "Approving…" : "Approve"}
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
                    <button type="button" disabled={busy} onClick={() => setRejecting(guest)} className={toolbarButton}>
                      {revoke.isPending && revoke.variables.id === guest.id ? "Revoking…" : "Revoke"}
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
        <ReasonDialog
          action={rejecting.status === "approved" ? "Revoke" : "Reject"}
          purpose={rejecting.name}
          requester={rejecting.club}
          onClose={() => setRejecting(null)}
          onAgree={(reason) => {
            setNote(null);
            if (rejecting.status === "approved") revoke.mutate({ id: rejecting.id, reason });
            else reject.mutate({ guest: rejecting, reason });
          }}
        />
      )}
    </>
  );
}

function GuestItem({ guest, children }: { guest: GuestRequest; children: ReactNode }) {
  return (
    <li className="gap-6 px-4 py-3 text-sm sm:flex sm:items-start sm:justify-between">
      <div className={`${rowTexts} xl:grid-cols-3 xl:items-start`}>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="min-w-0 text-base font-semibold wrap-break-word">{guest.name}</h2>
            {guest.arrivedAt ? (
              <Badge look="good" label="Arrived" />
            ) : guest.status === "approved" ? (
              <Badge look="good" label={guest.emailed ? "Approved, emailed" : "Approved, not emailed"} />
            ) : (
              guest.status !== "waiting" && <Badge look="bad" label={guest.status === "revoked" ? "QR revoked" : "Rejected"} />
            )}
          </div>
          <p className="text-ink-soft wrap-break-word">
            {guest.event} · {guest.club}
          </p>
          {guest.phones.length > 0 && (
            <p>
              <Phones phones={guest.phones} />
            </p>
          )}
        </div>
        <GuestFacts guest={guest}>
          {guest.rejectionReason && <p className="mt-1 text-danger-ink wrap-break-word">{guest.status === "revoked" ? "QR revoked" : "Rejected"}: {guest.rejectionReason}</p>}
          <p className="mt-1 text-xs text-ink-soft">
            {guest.arrivedAt ? `Arrived ${formatMoment(guest.arrivedAt)}` : `Asked ${formatMoment(guest.askedAt)}`}
          </p>
        </GuestFacts>
      </div>
      {/* As wide as its most buttons, so the columns line up from row to row */}
      <div className={`flex shrink-0 flex-wrap gap-2 max-sm:mt-3 xl:justify-end ${guest.status === "waiting" ? "xl:w-44" : "xl:w-72"}`}>{children}</div>
    </li>
  );
}
