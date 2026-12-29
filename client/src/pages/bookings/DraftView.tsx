import type { CalendarBooking, Draft, Placed, Venue, WaitingRequest } from "@fest/shared";
import { useRef, useState } from "react";
import { useConfirm } from "../../components/ConfirmDialog";
import { Dialog } from "../../components/Dialog";
import { Loading } from "../../components/Loading";
import { Problem } from "../../components/Problem";
import { mainButton, panelScroll, plainButton, toolbarButton } from "../../components/styles";
import { useConfirmPlan } from "../../lib/allotment";
import { useBookingWindow, useCalendar } from "../../lib/bookings";
import { formatRange } from "../../lib/time";
import { blockedLook, DayButtons, LegendItem, Timeline } from "../venues/Timeline";
import { Badge } from "./Badge";
import { ChangeDialog, findClash, type Place } from "./ChangeDialog";

const views = ["List", "Rooms"] as const;
type View = (typeof views)[number];

// Which preference a place is, or null for a room the club did not list.
function choiceOf({ venue, startsAt }: Place, request?: WaitingRequest) {
  const at = request?.choices.findIndex((choice) => choice.venueId === venue.id && (choice.startsAt === null || choice.startsAt === startsAt));
  return at === undefined || at < 0 ? null : at + 1;
}

interface DraftViewProps {
  draft: Draft;
  requests: WaitingRequest[];
  venues: Venue[];
  onSearchAgain: () => void;
  onDiscard: () => void;
  onSaved: (total: number) => void;
}

export function DraftView({ draft, requests, venues, onSearchAgain, onDiscard, onSaved }: DraftViewProps) {
  const { plans, firstComeFirstServed, ownLeftOut } = draft;
  const [leftOut, setLeftOut] = useState<string[]>([]);
  const [changes, setChanges] = useState<Record<string, Place>>({});
  const [notes, setNotes] = useState<Record<string, string>>({}); // for the clubs
  const [changing, setChanging] = useState<string | null>(null);
  const [view, setView] = useState<View>("List");
  const scroller = useRef<HTMLDivElement>(null);
  const calendar = useCalendar();
  const hours = useBookingWindow();
  const confirm = useConfirmPlan();
  const ask = useConfirm();

  const requestOf = (id: string) => requests.find((request) => request.id === id);
  const unplaced = draft.unplaced.filter(({ id }) => !(id in changes));
  // The ones that were given a room here come first, right below those without one.
  const placedHere = draft.unplaced.flatMap((one): Placed[] => {
    const place = changes[one.id];
    const request = requestOf(one.id);
    return place && request ? [{ ...one, ...place, headcount: request.headcount, choice: choiceOf(place, request) }] : [];
  });
  const placed = [
    ...placedHere,
    ...draft.placed.map((one) => {
      const place = changes[one.id];
      return place ? { ...one, ...place, choice: choiceOf(place, requestOf(one.id)) } : one;
    }),
  ];
  const chosen = placed.filter(({ id }) => !leftOut.includes(id));
  const total = placed.length + unplaced.length;
  const firstChoices = placed.filter(({ choice }) => choice === 1).length;

  // A request that nobody decided in time does not take the room.
  const old = (calendar.data ?? []).filter(({ status }) => status !== "pending");
  const fresh = chosen.map((one): CalendarBooking => ({ ...one, venueId: one.venue.id, status: "approved" }));
  const othersOf = (id: string) => [...old, ...fresh.filter((one) => one.id !== id)];
  const usedRooms = venues.filter(({ id }) => fresh.some(({ venueId }) => venueId === id));
  const opened = placed.find(({ id }) => id === changing);
  const openedRequest = changing ? requestOf(changing) : undefined;

  function change(id: string, place: Place, note: string) {
    const { [id]: _note, ...otherNotes } = notes;
    setNotes(note.trim() ? { ...otherNotes, [id]: note.trim() } : otherNotes);
    const before = draft.placed.find((one) => one.id === id);
    const isSame = before?.venue.id === place.venue.id && before.startsAt === place.startsAt && before.endsAt === place.endsAt;
    const { [id]: _previous, ...rest } = changes;
    setChanges(isSame ? rest : { ...rest, [id]: place });
    setLeftOut(leftOut.filter((one) => one !== id));
  }

  // A new search starts from the requests, so it does not know about changes in this draft.
  async function leave(action: string, go: () => void) {
    const total = new Set([...Object.keys(changes), ...Object.keys(notes)]).size;
    const question = {
      title: "Lose your changes?",
      details: [`You changed ${total === 1 ? "1 booking" : `${total} bookings`} in this draft.`],
      action,
    };
    if (total === 0 || (await ask(question))) go();
  }

  const toggle = (id: string) => {
    if (placedHere.some((one) => one.id === id)) {
      // It had no room before, so it goes back to those.
      const { [id]: _place, ...rest } = changes;
      return setChanges(rest);
    }
    setLeftOut(leftOut.includes(id) ? leftOut.filter((one) => one !== id) : [...leftOut, id]);
  };
  const save = () =>
    confirm.mutate(
      { placed: chosen.map(({ id, venue, startsAt, endsAt }) => ({ id, venueId: venue.id, startsAt, endsAt, edited: id in changes, note: notes[id] })) },
      { onSuccess: () => onSaved(chosen.length) },
    );

  return (
    <>
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-line p-4 text-sm">
        <div className="min-w-0 flex-1 basis-80">
          <h2 className="text-base font-semibold">
            Draft: {placed.length} of {total} requests have a room
          </h2>
          <p className="mt-1 text-ink-soft">
            {placed.length > 0 && `${firstChoices} of them got their first preference. `}First come, first served would have placed {firstComeFirstServed}. Best of{" "}
            {plans.toLocaleString("en-IN")} {plans === 1 ? "plan" : "plans"}.
          </p>
          {ownLeftOut > 0 && (
            <p className="mt-1 text-ink-soft">
              {ownLeftOut === 1 ? "Your own request is" : `Your own ${ownLeftOut} requests are`} not included. Someone else has to allot{" "}
              {ownLeftOut === 1 ? "it" : "them"}.
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={confirm.isPending} onClick={() => leave("Discard", onDiscard)} className={toolbarButton}>
            Discard
          </button>
          <button type="button" disabled={confirm.isPending} onClick={() => leave("Search again", onSearchAgain)} className={toolbarButton}>
            Search again
          </button>
          <button type="button" disabled={chosen.length === 0 || confirm.isPending} onClick={save} className={`${mainButton} h-10`}>
            {confirm.isPending ? "Saving…" : `Approve ${chosen.length}`}
          </button>
        </div>
      </div>
      <Problem error={confirm.error} />
      <div className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2 border-b border-line px-4 py-2 text-sm">
        <div role="group" aria-label="Show the draft as" className="flex gap-1">
          {views.map((name) => (
            <button
              key={name}
              type="button"
              aria-pressed={view === name}
              onClick={() => setView(name)}
              className={`rounded-md px-3 py-1.5 font-medium ${view === name ? "bg-brand-tint text-brand-ink" : "text-ink-soft hover:bg-subtle hover:text-ink"}`}
            >
              {name}
            </button>
          ))}
        </div>
        <p className="text-ink-soft">Click a new booking to edit it or add a note.</p>
        {view === "Rooms" && unplaced.length > 0 && (
          <button type="button" onClick={() => setView("List")} className="font-medium text-brand-ink hover:underline">
            {unplaced.length} without a room
          </button>
        )}
        {view === "Rooms" && (
          <>
            <div className="flex gap-4 text-xs text-ink-soft md:ml-auto">
              <LegendItem look="bg-brand" label="New" />
              <LegendItem look="bg-track" label="Already booked" />
              <LegendItem look={`border border-line-strong ${blockedLook}`} label="Blocked" />
            </div>
            {hours.data && <DayButtons times={hours.data} scroller={scroller} />}
          </>
        )}
      </div>
      {view === "Rooms" &&
        (!calendar.data || !hours.data ? (
          <Loading
            what="the rooms"
            failed={calendar.isError || hours.isError}
            onRetry={() => {
              calendar.refetch();
              hours.refetch();
            }}
            inPanel
          />
        ) : usedRooms.length === 0 ? (
          <p className="p-4">No room gets a new booking.</p>
        ) : (
          <Timeline
            venues={usedRooms}
            bookings={[...old, ...fresh.map((one) => ({ ...one, isNew: true }))]}
            times={hours.data}
            scroller={scroller}
            onChange={({ id }) => setChanging(id)}
          />
        ))}
      {view === "List" && (
        <div className={panelScroll}>
          {unplaced.length > 0 && (
            <section className="border-b border-line p-4 text-sm">
              <h3 className="font-semibold">No room ({unplaced.length})</h3>
              <p className="mt-1 text-ink-soft">These keep waiting, unless you place them here or reject them.</p>
              <ul className="mt-2 space-y-2">
                {unplaced.map(({ id, purpose, requestedBy, priority, reason }) => (
                  <li key={id} className="flex items-center justify-between gap-3">
                    <div className="min-w-0 wrap-break-word">
                      <span className="font-medium">{purpose}</span> · {requestedBy}
                      {priority !== null && ` · priority ${priority}`}
                      <span className="block text-ink-soft">{reason}.</span>
                    </div>
                    {requestOf(id) && (
                      <button type="button" aria-label={`Place ${purpose}`} onClick={() => setChanging(id)} className={toolbarButton}>
                        Place
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}
          <ul className="divide-y divide-line">
            {placed.map((one) => {
              const isOut = leftOut.includes(one.id);
              return (
                <PlacedItem
                  key={one.id}
                  placed={one}
                  checked={!isOut}
                  isChanged={one.id in changes}
                  note={notes[one.id]}
                  // Its time can be given to someone else while it is left out.
                  usedBy={isOut ? (findClash({ ...one, venueId: one.venue.id }, othersOf(one.id))?.purpose ?? null) : null}
                  onToggle={() => toggle(one.id)}
                  onChange={() => setChanging(one.id)}
                />
              );
            })}
          </ul>
        </div>
      )}
      {openedRequest && (
        <ChangeDialog
          key={openedRequest.id}
          place={opened}
          request={openedRequest}
          venues={venues}
          others={othersOf(openedRequest.id)}
          note={notes[openedRequest.id] ?? ""}
          onSave={(place, note) => change(openedRequest.id, place, note)}
          onLeaveOut={opened && !leftOut.includes(opened.id) ? () => toggle(opened.id) : undefined}
          onClose={() => setChanging(null)}
        />
      )}
      {opened && !openedRequest && (
        <Dialog title={`"${opened.purpose}" cannot be edited`} onClose={() => setChanging(null)}>
          {(close) => (
            <>
              <p className="mt-2 text-sm text-ink-soft">
                This request is not waiting any more. Search again for a new draft.
              </p>
              <div className="mt-4 flex justify-end">
                <button type="button" onClick={close} className={plainButton}>
                  Close
                </button>
              </div>
            </>
          )}
        </Dialog>
      )}
    </>
  );
}

interface PlacedItemProps {
  placed: Placed;
  checked: boolean;
  isChanged: boolean;
  note: string | undefined;
  usedBy: string | null;
  onToggle: () => void;
  onChange: () => void;
}

function PlacedItem({ placed, checked, isChanged, note, usedBy, onToggle, onChange }: PlacedItemProps) {
  const { purpose, requestedBy, headcount, venue, startsAt, endsAt, choice, priority } = placed;
  const label = choice ? `Preference ${choice}` : "Any room";
  return (
    <li className="flex items-stretch text-sm hover:bg-subtle">
      <label className="flex cursor-pointer items-start py-3 pr-3 pl-4 has-disabled:cursor-default">
        <input
          type="checkbox"
          aria-label={`Approve ${purpose}`}
          checked={checked}
          disabled={usedBy !== null}
          onChange={onToggle}
          className="mt-0.5 size-4 shrink-0 accent-tick"
        />
      </label>
      <button type="button" onClick={onChange} className="flex min-w-0 flex-1 items-start gap-3 py-3 pr-4 text-left -outline-offset-2">
        <span className={`min-w-0 flex-1 wrap-break-word ${checked ? "" : "opacity-60"}`}>
          <span className="font-medium">{purpose}</span> · {requestedBy} ({headcount.toLocaleString("en-IN")} people)
          <span className="mt-0.5 block text-ink-soft">
            {venue.name} ({venue.capacity.toLocaleString("en-IN")} people) · {formatRange(startsAt, endsAt)}
            {priority !== null && ` · priority ${priority}`}
            {isChanged && " · set by hand"}
          </span>
          {note && <span className="mt-0.5 block whitespace-pre-line">Note: {note}</span>}
          {usedBy !== null && <span className="mt-0.5 block">"{usedBy}" has this time now. Click to choose another.</span>}
        </span>
        <Badge label={label} look={choice === 1 ? "good" : "quiet"} />
      </button>
    </li>
  );
}
