import type { OwnStall, Stall } from "@fest/shared";
import { useState } from "react";
import { mainButton, rowOpener } from "../../components/styles";
import { useStalls } from "../../lib/wallet";
import { Badge } from "../bookings/Badge";
import { PayDialog } from "./PayDialog";

// Every stall. Pressing one that is open starts a payment to it, without its QR or code.
export function StallList({ balancePaise }: { balancePaise: number }) {
  const { data: stalls, isError, refetch } = useStalls();
  const [paying, setPaying] = useState<Stall | null>(null);
  if (!stalls) {
    return isError ? (
      <div role="alert" className="p-4">
        <p>Could not load the stalls.</p>
        <button type="button" onClick={() => refetch()} className={`${mainButton} mt-3`}>
          Try again
        </button>
      </div>
    ) : (
      <p role="status" className="p-4">
        Loading…
      </p>
    );
  }
  return (
    <>
      {stalls.length === 0 && <p className="p-4 text-ink-soft">There are no stalls yet.</p>}
      <ul className="divide-y divide-line">
        {stalls.map((stall) => (
          <Row key={stall.code} stall={stall} onPay={() => setPaying(stall)} />
        ))}
      </ul>
      {paying && <PayDialog stall={paying} balancePaise={balancePaise} onClose={() => setPaying(null)} />}
    </>
  );
}

function Row({ stall: { name, open }, onPay }: { stall: OwnStall; onPay: () => void }) {
  return (
    <li className={`relative flex min-h-13 items-center justify-between gap-4 px-4 py-3 text-sm ${open ? "hover:bg-subtle" : ""}`}>
      {open ? (
        <button type="button" aria-label={`Pay ${name}`} onClick={onPay} className={`${rowOpener} min-w-0 font-medium wrap-break-word`}>
          {name}
        </button>
      ) : (
        <span className="min-w-0 text-ink-soft wrap-break-word">{name}</span>
      )}
      {open ? (
        <span aria-hidden="true" className="shrink-0 font-medium text-brand-ink">
          Pay
        </span>
      ) : (
        <Badge look="quiet" label="Closed" />
      )}
    </li>
  );
}
