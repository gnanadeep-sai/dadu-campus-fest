import { type ReactNode, useRef, useState } from "react";

interface PopoverProps {
  label: string; // read out by screen readers, for the button and the panel
  trigger: ReactNode;
  triggerClass: string;
  // Where the panel sits. It is placed against the nearest "relative" element, by default this one.
  panelClass: string;
  wrapperClass?: string;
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
            className={`absolute top-full z-20 mt-1 w-60 rounded-md border border-slate-300 bg-white p-3 text-sm font-normal text-slate-900 shadow-lg ${panelClass}`}
          >
            {children(close)}
          </div>
        </>
      )}
    </div>
  );
}
