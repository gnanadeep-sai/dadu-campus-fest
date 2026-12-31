import type { EventPage as Event } from "@fest/shared";
import { MenuIcon } from "../../components/icons";
import { roomTexts } from "./roomTexts";

interface GettingReadyProps {
  event: Event;
  onRoom: (() => void) | undefined; // left out while there is nothing to request
  onChange: () => void;
  onHelpers: () => void;
}

// What an event still needs. It disappears once the first three are done; helpers are optional.
export function GettingReady({ event, onRoom, onChange, onHelpers }: GettingReadyProps) {
  const { room, description, phones, helpers } = event;
  const steps = [
    { label: "A room", done: room.state === "booked", note: room.state === "waiting" ? "Waiting for a coordinator" : roomTexts[room.state], action: "Request", onPress: onRoom },
    { label: "A description", done: description !== null, note: "Tells people why to come", action: "Add", onPress: onChange },
    { label: "A contact number", done: phones.length > 0, note: "For people with questions", action: "Add", onPress: onChange },
    { label: "Helpers", done: helpers.length > 0, note: "Optional: people who scan passes with you", action: "Add", onPress: onHelpers },
  ];
  if (steps.slice(0, 3).every(({ done }) => done)) return null;
  return (
    <section className="mb-4 rounded-xl border border-brand-ink bg-surface p-4 text-sm">
      <h2 className="text-base font-semibold">Getting ready</h2>
      <ul className="mt-2 grid gap-x-8 gap-y-1 sm:grid-cols-2 xl:grid-cols-4">
        {steps.map(({ label, done, note, action, onPress }) => (
          <li key={label} className="flex min-h-11 items-center gap-3">
            <span className={`flex size-6 shrink-0 items-center justify-center rounded-full border ${done ? "border-transparent bg-brand-tint text-brand-ink" : "border-line-strong"}`}>
              {done && <MenuIcon name="tick" />}
            </span>
            <span className="min-w-0 flex-1">
              <span className={done ? "text-ink-soft" : "font-medium"}>{label}</span>
              {done ? <span className="sr-only">, done</span> : <span className="block text-xs text-ink-soft">{note}</span>}
            </span>
            {!done && onPress && (
              <button type="button" aria-label={`${action}: ${label}`} onClick={onPress} className="shrink-0 px-1 py-2 font-medium text-brand-ink hover:underline">
                {action}
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
