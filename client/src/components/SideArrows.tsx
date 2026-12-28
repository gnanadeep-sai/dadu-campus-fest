import { type RefObject, useEffect, useRef } from "react";
import { ArrowIcon } from "./icons";
import { lessMotion, useSwipe } from "./useSwipe";

interface SideArrowsProps {
  // Left out at the first and the last one.
  onPrevious?: () => void;
  onNext?: () => void;
}

// A press goes down at once and springs back. An arrow key does not press the button for real, so
// this shows the same: down for a moment, then up, with nothing in between.
function pushDown(button: HTMLButtonElement | null) {
  const pressed = { backgroundColor: "var(--color-brand)", borderColor: "var(--color-brand)", color: "white", boxShadow: "none" };
  const down = lessMotion() ? pressed : { ...pressed, scale: 0.93 };
  button?.animate([down, down], { duration: 90 });
}

// Go through a list from inside a popup, like photos: with these, or with the arrow keys. They
// stay in one place on the screen, however tall the popup is. Give them to Dialog as "around".
// "popover" puts the leaving cards and the arrows on layers of their own, so the arrows stay put
// and can be pressed while the cards move.
export function SideArrows({ onPrevious, onNext }: SideArrowsProps) {
  const previous = useRef<HTMLButtonElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  const { strip, swipe } = useSwipe();
  const goBack = onPrevious && (() => swipe("previous", onPrevious));
  const goOn = onNext && (() => swipe("next", onNext));

  useEffect(() => {
    function press({ key }: KeyboardEvent) {
      const [button, go] = key === "ArrowLeft" ? [previous, goBack] : key === "ArrowRight" ? [next, goOn] : [];
      if (!button || !go) return;
      pushDown(button.current);
      go();
    }
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  });

  return (
    <>
      <div ref={strip} popover="manual" inert className="m-0 h-full overflow-hidden bg-transparent text-ink empty:hidden" />
      <div popover="manual" className="pointer-events-none m-0 size-full bg-transparent">
        {(goBack || goOn) && (
          <>
            <Arrow button={previous} label="Previous" direction="left" onPress={goBack} place="left-[calc(50%-3.25rem)] sm:left-[calc(50%-19.5rem)]" />
            <Arrow button={next} label="Next" direction="right" onPress={goOn} place="right-[calc(50%-3.25rem)] sm:right-[calc(50%-19.5rem)]" />
          </>
        )}
      </div>
    </>
  );
}

interface ArrowProps {
  button: RefObject<HTMLButtonElement | null>;
  label: string;
  direction: "left" | "right";
  place: string;
  onPress?: () => void;
}

// At the end of the list the arrow stays, greyed out, and catches the press. Without it, pressing
// once too often would land outside the popup and close it. "aria-disabled" and not "disabled",
// because browsers do not agree on where a press on a disabled button goes.
function Arrow({ button, label, direction, place, onPress }: ArrowProps) {
  const look = onPress
    ? "bg-raised text-ink shadow-lg hover:border-brand-ink hover:text-brand-ink active:border-brand active:bg-brand active:text-white active:shadow-none motion-safe:transition-[scale] motion-safe:duration-200 motion-safe:ease-[cubic-bezier(0.3,2.2,0.5,1)] motion-safe:active:scale-93 motion-safe:active:duration-0"
    : "cursor-default bg-surface text-ink-faint/50";
  return (
    <button
      ref={button}
      type="button"
      aria-label={label}
      aria-disabled={!onPress}
      onClick={onPress}
      className={`pointer-events-auto fixed flex size-11 items-center justify-center rounded-full border border-line-strong max-sm:bottom-5 sm:top-1/2 sm:-translate-y-1/2 ${place} ${look}`}
    >
      <ArrowIcon direction={direction} />
    </button>
  );
}
