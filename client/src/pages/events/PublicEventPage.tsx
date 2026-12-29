import type { CurrentUser, PublicEvent, ScheduleItem } from "@fest/shared";
import { useState } from "react";
import { Link, useLocation } from "react-router";
import { mainButton, plainButton } from "../../components/styles";
import { isNotFound } from "../../lib/api";
import { usePublicEvent, useSchedule } from "../../lib/events";
import { Badge } from "../bookings/Badge";
import { LoginPage } from "../LoginPage";
import { NotFoundPage } from "../NotFoundPage";
import { EventFacts } from "./EventFacts";
import { GetPassesDialog, mostPasses } from "./GetPassesDialog";
import { PassDialog } from "./PassDialog";
import { noPasses, passNote, passWords } from "./passTexts";
import { ShareButton } from "./ShareButton";

// The page behind a shared link. Anyone can read it; only getting a pass needs an account. Signing in
// happens on this same page, so people end up at the event again.
export function PublicEventPage({ user }: { user: CurrentUser | null }) {
  const id = useLocation().pathname.split("/")[2] ?? "";
  const { data: event, error, refetch } = usePublicEvent(id, user?.id);
  const [signingIn, setSigningIn] = useState(false);

  if (!event) {
    if (isNotFound(error)) return <NotFoundPage />;
    return error ? (
      <div role="alert">
        <p>Could not load this event.</p>
        <button type="button" onClick={() => refetch()} className={`${mainButton} mt-3`}>
          Try again
        </button>
      </div>
    ) : (
      <p role="status">Loading…</p>
    );
  }
  const isOver = event.endsAt !== null && Date.parse(event.endsAt) <= Date.now();
  const isOn = !event.cancelled && !isOver;
  return (
    <>
      <article className="mx-auto max-w-xl rounded-xl border border-line-strong bg-surface p-5 sm:p-8">
        {!isOn && (
          <div className="mb-3 flex">
            <Badge look={event.cancelled ? "bad" : "quiet"} label={event.cancelled ? "Cancelled" : "Over"} />
          </div>
        )}
        <h1 className="text-2xl font-bold wrap-break-word">{event.name}</h1>
        <EventFacts event={event} passNote={isOn ? passNote(event) : null} />
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <ShareButton event={event} />
          {isOn && (user ? <MyButtons event={event} user={user} /> : !signingIn && !noPasses(event) && (
            <button type="button" onClick={() => setSigningIn(true)} className={mainButton}>
              Sign in to get a pass
            </button>
          ))}
        </div>
      </article>
      {signingIn && !user && (
        <div className="mx-auto mt-8 max-w-xl">
          <LoginPage />
        </div>
      )}
    </>
  );
}

// What a signed-in person can do here. The schedule knows how many passes they have.
function MyButtons({ event: { id }, user }: { event: PublicEvent; user: CurrentUser }) {
  const event = useSchedule().data?.find((one) => one.id === id);
  const [open, setOpen] = useState<"get" | { first?: string } | null>(null);
  if (!event) return null;
  if (event.isOwn) {
    return (
      <Link to={`/event/${id}`} className={mainButton}>
        Manage event
      </Link>
    );
  }
  return (
    <>
      <PassButtons event={event} canGet={user.permissions.canGetPasses} onGet={() => setOpen("get")} onShow={() => setOpen({})} />
      {open === "get" && <GetPassesDialog event={event} onDone={(first) => setOpen({ first })} onClose={() => setOpen((now) => (now === "get" ? null : now))} />}
      {open !== null && open !== "get" && <PassDialog eventId={id} {...open} saysWhere onClose={() => setOpen(null)} />}
    </>
  );
}

function PassButtons({ event, canGet, onGet, onShow }: { event: ScheduleItem; canGet: boolean; onGet: () => void; onShow: () => void }) {
  const words = passWords(event);
  return (
    <>
      {canGet && mostPasses(event) > 0 && (
        <button type="button" onClick={onGet} className={event.myPasses > 0 ? plainButton : mainButton}>
          {words.more}
        </button>
      )}
      {event.myPasses > 0 && (
        <button type="button" onClick={onShow} className={mainButton}>
          {words.show}
        </button>
      )}
    </>
  );
}
