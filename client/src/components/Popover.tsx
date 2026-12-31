import { type ReactNode, useRef, useState } from "react";
import { popup } from "./styles";

interface PopoverProps {
  label: string; // read out by screen readers, for the button and the panel
  trigger: ReactNode;
  triggerClass: string;
  // Where the panel sits. It is placed against the nearest "relative" element, by default this one.
  panelClass: string;
  wrapperClass?: string;
  width?: string;
  position?: string; // just under the button, unless the parent would cut the panel off
  disabled?: boolean;
  children: (close: () => void) => ReactNode;
}

// If the panel opens partly out of view, scroll just enough to show all of it. A page does not scroll
// sideways, so there the panel itself moves.
function showFully(panel: HTMLDivElement | null) {
  if (!panel) return;
  const EDGE = 8;
  const { left, right } = panel.getBoundingClientRect();
  if (left < EDGE) panel.style.marginRight = `${left - EDGE}px`;
  else if (right > window.innerWidth - EDGE) panel.style.marginLeft = `${window.innerWidth - EDGE - right}px`;
  panel.scrollIntoView({ block: "nearest" });
}

// A button that opens a small panel. Escape or a click outside closes it.
export function Popover({
  label,
  trigger,
  triggerClass,
  panelClass,
  wrapperClass = "relative",
  width = "w-60",
  position = "absolute top-full mt-1",
  disabled = false,
  children,
}: PopoverProps) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);

  function close() {
    setOpen(false);
    button.current?.focus(); // so keyboard users continue from where they were
  }

  return (
    <div
      className={wrapperClass}
      // Here and not on the panel, because after a click the keyboard is still at the button
      onKeyDown={(event) => {
        if (open && event.key === "Escape") close();
      }}
    >
      <button
        ref={button}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={label}
        title={label}
        disabled={disabled}
        onClick={() => setOpen(!open)}
        className={triggerClass}
      >
        {trigger}
      </button>
      {open && (
        <>
          {/* z-30: above the sticky date header of the calendar, which is z-20 */}
          <div aria-hidden="true" onClick={close} className="fixed inset-0 z-30" />
          <div
            ref={showFully}
            role="dialog"
            aria-label={label}
            className={`${popup} ${position} z-30 ${width} p-3 font-normal ${panelClass}`}
          >
            {children(close)}
          </div>
        </>
      )}
    </div>
  );
}
