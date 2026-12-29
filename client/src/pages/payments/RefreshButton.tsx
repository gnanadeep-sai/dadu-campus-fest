import { useState } from "react";
import { RefreshIcon } from "../../components/icons";
import { toolbarButton } from "../../components/styles";

const SHORTEST_MS = 600; // a quicker answer would look as if nothing had happened

// The list also updates by itself every 2 seconds. This is for people who are waiting for a payment.
export function RefreshButton({ onRefresh }: { onRefresh: () => Promise<unknown> }) {
  const [refreshing, setRefreshing] = useState(false);

  async function press() {
    if (refreshing) return;
    setRefreshing(true);
    await Promise.all([onRefresh(), new Promise((done) => setTimeout(done, SHORTEST_MS))]);
    setRefreshing(false);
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
