import type { Direction, GateMovement } from "@fest/shared";
import { useState } from "react";
import { Phones } from "../../components/Phones";
import { fittedPage, pageTitle, panel, panelScroll } from "../../components/styles";
import { useGateScan, useMainGate } from "../../lib/main-gate";
import { formatTime } from "../../lib/time";
import { Scanner } from "./Scanner";

const directions: { value: Direction; label: string }[] = [
  { value: "in", label: "Entry" },
  { value: "out", label: "Exit" },
];

// Where attendees come and go, and guests from outside arrive.
export function MainGatePage() {
  const { data, isError, error } = useMainGate();
  const scan = useGateScan();
  const [direction, setDirection] = useState<Direction>("in");
  if (!data) return <p role="status">{isError ? error.message : "Loading…"}</p>;
  return (
    <section data-own-scroll className={fittedPage}>
      <div className={pageTitle}>
        <h1 className="text-xl font-bold">Main gate</h1>
        <div className="flex shrink-0 gap-6 text-right text-sm text-ink-soft tabular-nums">
          <p>
            <span className="block text-2xl font-bold text-ink">{data.attendeesInside}</span>
            {data.attendeesInside === 1 ? "attendee" : "attendees"} inside
          </p>
          <p>
            <span className="block text-2xl font-bold text-ink">{data.guests.arrived}</span>
            of {data.guests.expected} guests in
          </p>
        </div>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-4 md:flex-row">
        <Scanner
          // A new scanner for each side, so the same person can be scanned out and straight back in
          key={direction}
          top={
            <fieldset className="grid grid-cols-2 gap-1 rounded-lg bg-subtle p-1 text-sm font-semibold">
              <legend className="sr-only">Which way people are going</legend>
              {directions.map(({ value, label }) => (
                <label
                  key={value}
                  className={`flex h-9 cursor-pointer items-center justify-center rounded-md has-focus-visible:outline-2 has-focus-visible:outline-brand-ink ${
                    direction === value ? "bg-brand text-white" : "text-ink-soft hover:text-ink"
                  }`}
                >
                  <input
                    type="radio"
                    name="direction"
                    checked={direction === value}
                    onChange={() => {
                      setDirection(value);
                      scan.reset();
                    }}
                    className="sr-only"
                  />
                  {label}
                </label>
              ))}
            </fieldset>
          }
          refusal={direction === "in" ? "Do not let in" : "Not scanned out"}
          waitingText={direction === "in" ? "Point the camera at the QR of an attendee or guest." : "Point the camera at the QR of an attendee who is leaving."}
          isPending={scan.isPending}
          error={scan.error}
          letIn={
            scan.data && (
              <>
                <p className="text-lg font-bold wrap-break-word">
                  {scan.data.direction === "in" ? "Let in" : "Scanned out"}: {scan.data.name}
                </p>
                <WhereTo guest={scan.data.guest} />
              </>
            )
          }
          onCode={(code, onDone) => scan.mutate({ code, direction }, { onSuccess: onDone })}
        />
        <div className={`${panel} md:flex md:flex-1`}>
          <h2 className="shrink-0 border-b border-line px-4 py-3 font-semibold">Latest</h2>
          <div className={panelScroll}>
            {data.latest.length === 0 && <p className="p-4 text-ink-soft">Nobody has been scanned yet.</p>}
            <ul className="divide-y divide-line">
              {data.latest.map(({ id, name, direction, at, guest }) => (
                <li key={id} className="flex items-start justify-between gap-4 px-4 py-3 text-sm">
                  <div className="min-w-0">
                    <p className="font-medium wrap-break-word">{name}</p>
                    <WhereTo guest={guest} />
                  </div>
                  <p className="shrink-0 text-right text-ink-soft tabular-nums">
                    <span className={`block font-medium ${direction === "in" ? "text-brand-ink" : "text-ink"}`}>{direction === "in" ? "In" : "Out"}</span>
                    {formatTime(at)}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}

// So whoever is at the gate can tell a guest where to go, or call the club.
function WhereTo({ guest }: Pick<GateMovement, "guest">) {
  if (!guest) return <p className="text-sm">Attendee</p>;
  const { event, club, phones, room } = guest;
  return (
    <div className="text-sm wrap-break-word">
      <p>
        Guest · {event} · {room ?? "room to be announced"}
      </p>
      <p>
        {club}
        {phones.length > 0 && (
          <>
            {" · "}
            <Phones phones={phones} />
          </>
        )}
      </p>
    </div>
  );
}
