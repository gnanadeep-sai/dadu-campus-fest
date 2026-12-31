import { type BookingWindow, type CalendarBooking, istTime, type Venue } from "@fest/shared";
import { type MouseEvent, type RefObject, useLayoutEffect, useRef, useState } from "react";
import { ArrowIcon, EditIcon } from "../../components/icons";
import { toolbarButton } from "../../components/styles";
import { addDays, dayOf, formatDay, formatRange, formatTime, HOUR } from "../../lib/time";

// Striped, so it does not rely on colour alone. Also used by the legend.
export const blockedLook =
  "bg-surface bg-[repeating-linear-gradient(135deg,var(--color-track)_0_2px,transparent_2px_7px)] text-ink-soft";

// In a draft, only the new bookings get the accent colour.
type TimelineBooking = CalendarBooking & { isNew?: boolean };

const HOUR_WIDTH = 24; // pixels
const LINE_EVERY = 3; // hours between two lines

// Turns a moment into a distance from the left edge, in pixels.
const placeOf = (moment: number, times: BookingWindow) =>
  ((moment - Date.parse(times.opensAt)) / HOUR) * HOUR_WIDTH;

// Every Indian day of the fest, cut to the booking hours. The first and last are often shorter.
function festDays(times: BookingWindow) {
  const opens = Date.parse(times.opensAt);
  const closes = Date.parse(times.closesAt);
  const days: { day: string; start: number; end: number }[] = [];
  for (let day = dayOf(new Date(opens)); istTime(day).getTime() < closes; day = addDays(day, 1)) {
    days.push({
      day,
      start: Math.max(opens, istTime(day).getTime()),
      end: Math.min(closes, istTime(addDays(day, 1)).getTime()),
    });
  }
  return days;
}

// The moments that get a line: 12 am, 3 am, 6 am, ...
function lineTimes(times: BookingWindow) {
  const lines: number[] = [];
  for (const { day, start, end } of festDays(times)) {
    for (let hour = 0; hour < 24; hour += LINE_EVERY) {
      const moment = istTime(day).getTime() + hour * HOUR;
      if (moment >= start && moment < end) lines.push(moment);
    }
  }
  return lines;
}

export function LegendItem({ look, label }: { look: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className={`size-3 rounded-sm ${look}`} /> {label}
    </span>
  );
}

// Where the timeline starts while the fest is on: one hour back, so what is running can be seen.
function nowPlace(times: BookingWindow) {
  const now = Date.now();
  return now > Date.parse(times.opensAt) && now < Date.parse(times.closesAt) ? Math.max(0, placeOf(now - HOUR, times)) : null;
}

export function DayButtons({ times, scroller }: Pick<TimelineProps, "times" | "scroller">) {
  const now = nowPlace(times);
  return (
    <div role="group" aria-label="Go to a day" className="flex max-w-full gap-1 overflow-x-auto [scrollbar-width:none]">
      {now !== null && (
        <button type="button" onClick={() => scroller.current?.scrollTo({ left: now, behavior: "smooth" })} className={`${toolbarButton} text-brand-ink`}>
          Now
        </button>
      )}
      {festDays(times).map(({ day, start }) => (
        <button
          key={day}
          type="button"
          onClick={() => scroller.current?.scrollTo({ left: placeOf(start, times), behavior: "smooth" })}
          className={toolbarButton}
        >
          {formatDay(new Date(start).toISOString())}
        </button>
      ))}
    </div>
  );
}

interface TimelineProps {
  venues: Venue[];
  bookings: TimelineBooking[];
  times: BookingWindow;
  scroller: RefObject<HTMLDivElement | null>;
  onRequest?: (venueId: string, startsAt: Date) => void;
  onUnblock?: (block: CalendarBooking, venue: Venue) => void;
  onEdit?: (venue: Venue) => void;
  onChange?: (booking: TimelineBooking) => void; // makes this a draft, where new bookings can be changed
}

// Rooms go down, time goes sideways. One box scrolls both ways: the hours stay at the top
// and the room names stay on the left.
export function Timeline({ venues, bookings, times, scroller, onRequest, onUnblock, onEdit, onChange }: TimelineProps) {
  const width = placeOf(Date.parse(times.closesAt), times);
  const lines = lineTimes(times);
  // Only once: later updates must not move what someone is looking at.
  const start = useRef(nowPlace(times));
  useLayoutEffect(() => {
    scroller.current?.scrollTo({ left: start.current ?? 0 });
  }, [scroller]);
  return (
    <div
      ref={scroller}
      role="region"
      aria-label="Bookings by room and time"
      tabIndex={0} // so the arrow keys can scroll it
      className="relative overflow-auto rounded-b-xl -outline-offset-2 max-md:max-h-[70dvh] md:min-h-0 md:flex-1"
    >
      <div className="w-max min-w-full">
        <Header times={times} width={width} lines={lines} />
        <ul className="divide-y divide-line">
          {venues.map((venue) => (
            <VenueRow
              key={venue.id}
              venue={venue}
              bookings={bookings.filter(({ venueId }) => venueId === venue.id)}
              times={times}
              width={width}
              firstLine={lines[0] === undefined ? 0 : placeOf(lines[0], times)}
              onRequest={onRequest && ((startsAt) => onRequest(venue.id, startsAt))}
              onUnblock={onUnblock && ((block) => onUnblock(block, venue))}
              onEdit={onEdit && (() => onEdit(venue))}
              onChange={onChange}
            />
          ))}
        </ul>
      </div>
    </div>
  );
}

function Header({ times, width, lines }: { times: BookingWindow; width: number; lines: number[] }) {
  return (
    <div aria-hidden="true" className="sticky top-0 z-20 flex border-b border-line-strong bg-surface text-xs">
      <div className="sticky left-0 z-10 w-72 shrink-0 bg-surface max-md:hidden" />
      <div style={{ width }} className="shrink-0">
        <div className="flex">
          {festDays(times).map(({ day, start, end }) => (
            <div key={day} style={{ width: ((end - start) / HOUR) * HOUR_WIDTH }} className="shrink-0 border-l border-line-strong pt-1">
              {/* Stays in view until its day has scrolled past */}
              <span className="sticky left-0 inline-block px-1.5 font-semibold md:left-72">{formatDay(istTime(day).toISOString())}</span>
            </div>
          ))}
        </div>
        <div className="relative h-5 text-ink-faint">
          {lines.map((line) => (
            <span key={line} style={{ left: placeOf(line, times) }} className="absolute pl-1.5 whitespace-nowrap">
              {formatTime(new Date(line).toISOString()).replace(":00", "")}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

const PRIVATE = "Private event"; // whose name only its club and the coordinators see
function describe({ status, purpose, requestedBy }: CalendarBooking) {
  if (status === "approved") return [purpose ?? PRIVATE, requestedBy].filter(Boolean).join(" · ");
  return status === "blocked" ? `Blocked · ${purpose}` : "Requested, not decided yet";
}

const blockLook = {
  approved: "bg-brand text-white",
  pending: "bg-track text-ink",
  blocked: blockedLook,
};

interface VenueRowProps {
  venue: Venue;
  bookings: TimelineBooking[];
  times: BookingWindow;
  width: number;
  firstLine: number;
  onRequest?: (startsAt: Date) => void;
  onUnblock?: (block: CalendarBooking) => void;
  onEdit?: () => void;
  onChange?: (booking: TimelineBooking) => void;
}

function VenueRow({ venue, bookings, times, width, firstLine, onRequest, onUnblock, onEdit, onChange }: VenueRowProps) {
  const [open, setOpen] = useState(false);
  const free = bookings.length === 0;
  const name = (
    <span className="wrap-break-word">
      <span className="font-medium">{venue.name}</span>{" "}
      <span className="whitespace-nowrap text-ink-soft">({venue.capacity.toLocaleString("en-IN")} people)</span>
    </span>
  );

  function requestAt(event: MouseEvent<HTMLDivElement>) {
    const x = event.clientX - event.currentTarget.getBoundingClientRect().left;
    onRequest?.(new Date(Date.parse(times.opensAt) + Math.floor(x / HOUR_WIDTH) * HOUR));
  }

  return (
    <li className="text-sm">
      <div className="flex flex-col items-start md:flex-row md:items-stretch">
        <div className="sticky left-0 z-10 flex min-h-8 max-w-[80vw] items-center bg-surface px-3 py-0.5 md:w-72 md:shrink-0">
          {free ? (
            <span className="pl-6">
              {name}
              <span className="sr-only">, free the whole time</span>
            </span>
          ) : (
            <button
              type="button"
              aria-expanded={open}
              onClick={() => setOpen(!open)}
              className="flex min-h-7 items-center gap-2 rounded-md text-left hover:text-brand-ink"
            >
              <span className="shrink-0">
                <ArrowIcon direction={open ? "down" : "right"} />
              </span>
              {name}
            </button>
          )}
          {onEdit && (
            <button
              type="button"
              aria-label={`Edit ${venue.name}`}
              onClick={onEdit}
              className="ml-auto flex size-7 shrink-0 items-center justify-center rounded-full text-ink-faint hover:bg-subtle hover:text-ink"
            >
              <EditIcon />
            </button>
          )}
        </div>

        {/* A picture, so screen readers skip it. The list below and "Request a room" do the same */}
        <div
          aria-hidden="true"
          onClick={onRequest && requestAt}
          title={onRequest && "Click a free time to request it"}
          style={{ width, backgroundSize: `${LINE_EVERY * HOUR_WIDTH}px 100%`, backgroundPositionX: firstLine }}
          className={`relative min-h-7 shrink-0 bg-[linear-gradient(to_right,currentColor_1px,transparent_1px)] text-line ${
            onRequest ? "cursor-pointer hover:bg-subtle" : ""
          }`}
        >
          {/* Requests first, so an approved booking is drawn on top of them */}
          {[...bookings]
            .sort((a, b) => b.status.localeCompare(a.status))
            .map((booking) => {
              const left = Math.max(0, placeOf(Date.parse(booking.startsAt), times));
              const isOld = onChange && !booking.isNew && booking.status === "approved";
              const right = Math.min(width, placeOf(Date.parse(booking.endsAt), times));
              return (
                <span
                  key={booking.id}
                  title={`${formatRange(booking.startsAt, booking.endsAt)}: ${describe(booking)}${booking.isNew ? ". Click to edit" : ""}`}
                  onClick={(event) => {
                    event.stopPropagation(); // this time is not free, so do not open the request form
                    if (booking.isNew && onChange) onChange(booking);
                    else setOpen(!open);
                  }}
                  style={{ left, width: right - left }}
                  className={`absolute inset-y-1 flex min-w-1 cursor-pointer items-center overflow-hidden rounded-sm border-x border-surface px-1 text-[0.6875rem] font-medium ${isOld ? "bg-track text-ink" : blockLook[booking.status]}`}
                >
                  {booking.status === "blocked" ? (
                    // A plain background, so the stripes do not run through the words
                    <span className="-ml-1 truncate bg-surface px-1">{booking.purpose}</span>
                  ) : (
                    <span className="truncate">{booking.status === "pending" ? "Requested" : (booking.purpose ?? PRIVATE)}</span>
                  )}
                </span>
              );
            })}
        </div>
      </div>

      {open && !free && (
        <ul className="sticky left-0 w-fit max-w-[80vw] space-y-1 pt-1 pr-3 pb-2 pl-9">
          {bookings.map((booking) => (
            <li key={booking.id} className="wrap-break-word">
              <span className="font-medium">{formatRange(booking.startsAt, booking.endsAt)}</span>{" "}
              <span className="text-ink-soft">{describe(booking)}</span>
              {booking.isNew && onChange && (
                <button type="button" onClick={() => onChange(booking)} className="ml-3 font-medium text-brand-ink hover:underline">
                  Change
                </button>
              )}
              {booking.status === "blocked" && onUnblock && (
                <button type="button" onClick={() => onUnblock(booking)} className="ml-3 font-medium text-brand-ink hover:underline">
                  Unblock
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}
