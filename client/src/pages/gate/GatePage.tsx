import type { Admitted } from "@fest/shared";
import { type FormEvent, useRef, useState } from "react";
import { Link, useParams } from "react-router";
import { ArrowIcon } from "../../components/icons";
import { QrCamera } from "../../components/QrCamera";
import { fittedPage, mainButton, pageTitle, panel, panelScroll, toolbarSearch } from "../../components/styles";
import { useCheckIn, useGate } from "../../lib/passes";
import { formatRange, formatTime } from "../../lib/time";

const kinds: Record<Admitted["kind"], string> = { visitor: "Pass holder", guest: "Guest", performer: "Performer" };
const SAME_PASS_MS = 3_000;

// Scans one pass after another. Nothing has to be pressed between two people.
export function GatePage() {
  const { eventId = "" } = useParams();
  const gate = useGate(eventId);
  const checkIn = useCheckIn();
  const [typed, setTyped] = useState("");
  // The camera sees the same QR many times a second, so a pass counts again only after it has
  // been out of sight for a while.
  const last = useRef({ code: "", seen: 0 });

  function read(code: string) {
    const now = Date.now();
    const same = last.current.code === code && now - last.current.seen < SAME_PASS_MS;
    if (!same && checkIn.isPending) return; // read again as soon as the one before is done
    last.current = { code, seen: now };
    if (!same) checkIn.mutate({ eventId, code });
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!checkIn.isPending) checkIn.mutate({ eventId, code: typed }, { onSuccess: () => setTyped("") });
  }

  const back = (
    <Link to="/events/check-in" className="mb-2 flex w-fit items-center gap-1 text-sm font-medium text-brand-ink hover:underline">
      <ArrowIcon direction="left" />
      All events
    </Link>
  );
  if (!gate.data) {
    return (
      <>
        {back}
        <p role="status">{gate.isError ? gate.error.message : "Loading…"}</p>
      </>
    );
  }
  const { name, venue, startsAt, endsAt, capacity, expected, admitted, latest } = gate.data;
  return (
    <section data-own-scroll className={fittedPage}>
      {back}
      <div className={pageTitle}>
        <div className="min-w-0">
          <h1 className="text-xl font-bold wrap-break-word">{name}</h1>
          <p className="text-sm text-ink-soft">
            {venue} ({capacity} pax) · {formatRange(startsAt, endsAt)}
          </p>
        </div>
        <p className="shrink-0 text-right text-sm text-ink-soft tabular-nums">
          <span className="block text-2xl font-bold text-ink">{admitted}</span>
          of {expected} let in
        </p>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-4 md:flex-row">
        <div className={`${panel} space-y-3 overflow-y-auto p-4 md:w-80 md:shrink-0`}>
          <QrCamera onRead={read} />
          <Result checkIn={checkIn} />
          <form onSubmit={submit} className="text-sm">
            <label htmlFor="pass-code" className="font-medium">
              Or type the code
            </label>
            <div className="mt-1 flex gap-2">
              <input
                id="pass-code"
                value={typed}
                maxLength={40}
                onChange={(event) => setTyped(event.target.value)}
                autoComplete="off"
                spellCheck={false}
                className={`${toolbarSearch} uppercase`}
              />
              <button type="submit" disabled={typed.trim() === "" || checkIn.isPending} className={`${mainButton} h-10`}>
                Check
              </button>
            </div>
          </form>
        </div>
        <div className={`${panel} md:flex md:flex-1`}>
          <h2 className="shrink-0 border-b border-line px-4 py-3 font-semibold">Latest</h2>
          <div className={panelScroll}>
            {latest.length === 0 && <p className="p-4 text-ink-soft">Nobody has been let in yet.</p>}
            <ul className="divide-y divide-line">
              {latest.map((person) => (
                <li key={person.id} className="flex items-center justify-between gap-4 px-4 py-3 text-sm">
                  <div className="min-w-0">
                    <p className="font-medium wrap-break-word">{person.name}</p>
                    <p className="text-ink-soft">
                      {kinds[person.kind]}
                      {person.people > 1 && ` · ${person.people} people`}
                    </p>
                  </div>
                  <span className="shrink-0 text-ink-soft tabular-nums">{formatTime(person.checkedInAt)}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}

// Large and in words, not only in colour, so it can be read at a glance in a queue.
function Result({ checkIn: { isPending, isSuccess, isError, data, error } }: { checkIn: ReturnType<typeof useCheckIn> }) {
  const look = isSuccess ? "bg-brand-tint text-brand-ink" : isError ? "bg-danger-tint text-danger-ink" : "bg-subtle text-ink-soft";
  return (
    <div role="status" className={`flex min-h-20 flex-col justify-center rounded-lg px-4 py-3 ${look}`}>
      {isSuccess ? (
        <>
          <p className="text-lg font-bold wrap-break-word">Let in: {data.name}</p>
          <p className={data.people > 1 ? "font-bold" : "text-sm"}>{data.people > 1 ? `${data.people} people` : kinds[data.kind]}</p>
        </>
      ) : isError ? (
        <>
          <p className="text-lg font-bold">Do not let in</p>
          <p className="text-sm wrap-break-word">{error.message}</p>
        </>
      ) : (
        <p>{isPending ? "Checking…" : "Point the camera at a pass."}</p>
      )}
    </div>
  );
}
