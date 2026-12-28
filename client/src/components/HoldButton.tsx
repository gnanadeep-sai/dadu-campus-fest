import { type KeyboardEvent, useEffect, useRef, useState } from "react";

const HOLD_MS = 1000;
const isPressKey = (event: KeyboardEvent) => event.key === "Enter" || event.key === " ";

// Works only when held down for a second, by mouse, finger or keyboard. A colour fills the button
// meanwhile, and letting go early does nothing.
export function HoldButton({ label, danger, disabled, onHeld }: { label: string; danger?: boolean; disabled?: boolean; onHeld: () => void }) {
  const [holding, setHolding] = useState(false);
  const timer = useRef<number>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  function start() {
    clearTimeout(timer.current);
    setHolding(true);
    timer.current = window.setTimeout(() => {
      setHolding(false); // the page may disable the button now, and then letting go is not reported
      onHeld();
    }, HOLD_MS);
  }
  function stop() {
    clearTimeout(timer.current);
    setHolding(false);
  }

  return (
    <button
      type="button"
      disabled={disabled}
      onPointerDown={(event) => event.button === 0 && start()}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onContextMenu={(event) => event.preventDefault()} // a long press on a phone opens a menu
      onKeyDown={(event) => {
        if (!isPressKey(event)) return;
        event.preventDefault(); // otherwise the key would also count as a click
        if (!event.repeat) start();
      }}
      onKeyUp={(event) => {
        if (!isPressKey(event)) return;
        event.preventDefault();
        stop();
      }}
      onBlur={stop}
      // Screen readers can only click, not hold. Their clicks have no mouse press, so detail is 0.
      onClick={(event) => event.detail === 0 && onHeld()}
      className={`relative touch-none overflow-hidden rounded-md px-4 py-2 font-semibold text-white select-none disabled:opacity-50 ${danger ? "bg-danger" : "bg-brand"}`}
    >
      <span
        aria-hidden="true"
        style={{ transitionDuration: holding ? `${HOLD_MS}ms` : "150ms" }}
        className={`absolute inset-0 origin-left bg-black/35 transition-transform ease-linear ${holding ? "scale-x-100" : "scale-x-0"}`}
      />
      <span className="relative">{label}</span>
    </button>
  );
}
