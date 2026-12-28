import { useEffect, useRef, useState } from "react";
import { RefreshIcon } from "../../components/icons";
import { toolbarButton } from "../../components/styles";

const SHORTEST_MS = 600; // otherwise a press just before an update would seem to do nothing

// The list updates by itself every 2 seconds, so this asks for nothing extra. It gives people who
// are waiting for a payment something to press, and turns until the next update has arrived.
export function RefreshButton({ updatedAt }: { updatedAt: number }) {
  const [pressedAt, setPressedAt] = useState<number>(); // the update that was on screen when pressed
  const [justPressed, setJustPressed] = useState(false);
  const timer = useRef<number>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const refreshing = justPressed || pressedAt === updatedAt;

  function press() {
    if (refreshing) return;
    setPressedAt(updatedAt);
    setJustPressed(true);
    timer.current = window.setTimeout(() => setJustPressed(false), SHORTEST_MS);
  }

  return (
    <button type="button" aria-busy={refreshing} onClick={press} className={`${toolbarButton} flex items-center gap-2 text-sm`}>
      <span className={refreshing ? "motion-safe:animate-spin" : ""}>
        <RefreshIcon />
      </span>
      {refreshing ? "Refreshing…" : "Refresh"}
    </button>
  );
}
