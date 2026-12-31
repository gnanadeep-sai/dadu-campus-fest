import { useEffect, useState } from "react";
import { RefreshIcon } from "./icons";
import { mainButton, plainButton } from "./styles";

// The button says "Trying…" for at least this long, because a server that is down can refuse
// at once, and then a press would seem to do nothing.
const TRYING_MS = 700;

interface LoadingProps {
  what: string; // such as "the events"
  failed: boolean;
  onRetry: () => void;
  inPanel?: boolean; // a panel has no space of its own around the text
  wholePage?: boolean; // nothing else is on the page
}

// In place of data that is not there yet, or that could not be loaded.
export function Loading({ what, failed, onRetry, inPanel, wholePage }: LoadingProps) {
  const [pressed, setPressed] = useState(false);
  const [triedBefore, setTriedBefore] = useState(false);

  // A new try sets "failed" to false, which stops this timer. It starts again if that try fails too.
  useEffect(() => {
    if (!pressed || !failed) return;
    const timer = setTimeout(() => {
      setPressed(false);
      setTriedBefore(true);
    }, TRYING_MS);
    return () => clearTimeout(timer);
  }, [pressed, failed]);

  if (!failed && !pressed) {
    return (
      <p role="status" className={inPanel ? "p-4" : undefined}>
        Loading…
      </p>
    );
  }
  const retry = () => {
    if (pressed) return;
    setPressed(true);
    onRetry();
  };
  return (
    <div className={`flex flex-col items-center px-4 text-center ${wholePage ? "py-20" : "py-8"}`}>
      <p role="alert" className={wholePage ? "text-lg font-semibold" : "font-medium"}>
        {triedBefore ? "Still could not load" : "Could not load"} {what}.
      </p>
      <p className="mt-1 text-sm text-ink-soft">Check your connection, or wait a moment.</p>
      {/* Not "disabled" while it tries, which would take the keyboard's focus away */}
      <button type="button" aria-disabled={pressed} onClick={retry} className={`${wholePage ? mainButton : plainButton} mt-4 min-w-36 aria-disabled:cursor-default aria-disabled:opacity-60`}>
        <span className={pressed ? "animate-spin" : undefined}>
          <RefreshIcon />
        </span>
        {pressed ? "Trying…" : "Try again"}
      </button>
    </div>
  );
}
