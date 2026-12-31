import { formatRupees } from "@fest/shared";
import { formatAgo } from "../../lib/time";
import { useLastPurchase } from "../../lib/wallet";

// Before paying, so nobody pays twice for the same thing without noticing. Nothing is shown the first time.
export function LastPurchase({ from }: { from: { stall: string } | { event: string } }) {
  const { data: last } = useLastPurchase(from);
  if (!last) return null;
  return (
    <p>
      Last purchase {"stall" in from ? "at this stall" : "for this event"} {formatAgo(last.createdAt)}: <span className="font-medium text-ink">{formatRupees(last.amountPaise)}</span>
    </p>
  );
}
