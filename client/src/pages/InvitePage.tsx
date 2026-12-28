import type { Invitation } from "@fest/shared";
import { type ReactNode, useState } from "react";
import { useLocation } from "react-router";
import { PassCode } from "../components/PassCode";
import { Phones } from "../components/Phones";
import { field, mainButton, plainButton } from "../components/styles";
import { useAnswerInvitation, useInvitation } from "../lib/events";
import { formatDay, formatRange, formatTime } from "../lib/time";

// What a guest sees after opening their private link. They need no account.
export function InvitePage() {
  const code = useLocation().hash.slice(1);
  const invitation = useInvitation(code);

  if (invitation.isPending) return <p role="status">Loading…</p>;
  if (!invitation.data) {
    return (
      <div role="alert">
        <h1 className="text-xl font-bold">Invitation not found</h1>
        <p className="mt-2 text-ink-soft">{invitation.error?.message}</p>
        <button type="button" onClick={() => invitation.refetch()} className={`${plainButton} mt-4`}>
          Try again
        </button>
      </div>
    );
  }
  return <Card key={code} code={code} invitation={invitation.data} />;
}

function Card({ code, invitation: { event, guest, state, pass } }: { code: string; invitation: Invitation }) {
  const [message, setMessage] = useState(guest.message ?? "");
  const [changing, setChanging] = useState(false);
  const reply = useAnswerInvitation();
  const asks = state === "open" && (guest.status === "invited" || changing);
  const send = (answer: "accepted" | "declined") =>
    reply.mutate({ code, answer, message }, { onSuccess: () => setChanging(false) });

  return (
    <article className="mx-auto max-w-xl rounded-xl border border-line-strong bg-surface p-5 sm:p-8">
      <p className="text-ink-soft">
        {guest.name}, {event.organiser} invites you {guest.kind === "performer" ? "to perform at" : "to"}
      </p>
      <h1 className="mt-1 text-2xl font-bold wrap-break-word">{event.name}</h1>
      {event.description && <p className="mt-3 whitespace-pre-line wrap-break-word">{event.description}</p>}
      <dl className="mt-5 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-[auto_1fr]">
        <Detail label="When">{event.startsAt && event.endsAt ? formatRange(event.startsAt, event.endsAt) : "To be announced"}</Detail>
        <Detail label="Where">{event.venue ?? "To be announced"}</Detail>
        {guest.arrivesAt && <Detail label="Please arrive">{`${formatDay(guest.arrivesAt)}, ${formatTime(guest.arrivesAt)}`}</Detail>}
        {guest.logistics && <Detail label="Arrangements">{guest.logistics}</Detail>}
        {event.phones.length > 0 && (
          <Detail label="Contact">
            <Phones phones={event.phones} />
          </Detail>
        )}
      </dl>

      <div className="mt-6 border-t border-line pt-5">
        {state === "cancelled" ? (
          <p className="font-medium text-danger-ink">This event was cancelled.</p>
        ) : asks ? (
          <>
            <label className="block text-sm font-medium">
              Message to the organisers <span className="font-normal text-ink-soft">(optional)</span>
              <textarea
                rows={2}
                maxLength={300}
                placeholder="Food preferences, equipment, questions"
                value={message}
                onChange={(changed) => setMessage(changed.target.value)}
                className={`${field} font-normal`}
              />
            </label>
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" disabled={reply.isPending} onClick={() => send("accepted")} className={mainButton}>
                I'll be there
              </button>
              <button type="button" disabled={reply.isPending} onClick={() => send("declined")} className={plainButton}>
                I can't come
              </button>
            </div>
          </>
        ) : (
          <div role="status">
            <p className="font-semibold">
              {guest.status === "accepted" ? "You said you are coming." : guest.status === "declined" ? "You said you cannot come." : "You did not answer in time."}
            </p>
            {guest.message && <p className="mt-1 text-sm whitespace-pre-line text-ink-soft wrap-break-word">“{guest.message}”</p>}
            {pass && state !== "over" && (
              <div className="mt-5">
                <PassCode {...pass} />
              </div>
            )}
            {state === "open" && !pass?.checkedInAt && (
              <button type="button" onClick={() => setChanging(true)} className={`${plainButton} mt-4`}>
                Change my answer
              </button>
            )}
          </div>
        )}
        {reply.isError && (
          <p role="alert" className="mt-3 text-sm text-danger-ink">
            {reply.error.message}
          </p>
        )}
      </div>
    </article>
  );
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="sm:col-span-2 sm:grid sm:grid-cols-subgrid">
      <dt className="text-ink-soft">{label}</dt>
      <dd className="font-medium whitespace-pre-line wrap-break-word">{children}</dd>
    </div>
  );
}
