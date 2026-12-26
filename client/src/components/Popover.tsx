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

// If the panel opens partly out of view, scroll just enough to show all of it.
const showFully = (panel: HTMLDivElement | null) => panel?.scrollIntoView({ block: "nearest" });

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
    <div className={wrapperClass}>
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
          <div aria-hidden="true" onClick={close} className="fixed inset-0 z-20" />
          <div
            ref={showFully}
            role="dialog"
            aria-label={label}
            onKeyDown={(event) => {
              if (event.key === "Escape") close();
            }}
            className={`${popup} ${position} z-20 ${width} p-3 font-normal ${panelClass}`}
          >
            {children(close)}
          </div>
        </>
      )}
    </div>
  );
}
