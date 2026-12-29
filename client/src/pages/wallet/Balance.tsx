import { formatRupees } from "@fest/shared";
import { useState } from "react";
import { BuyCouponDialog } from "./BuyCouponDialog";
import { PayDialog } from "./PayDialog";

// On the coloured card the usual buttons would not stand out, so it has its own two.
const cardButton = "shrink-0 rounded-md border px-4 py-2 font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white";
const first = `${cardButton} border-transparent bg-accent text-on-accent hover:bg-accent-hover`;
const second = `${cardButton} border-white/50 text-white hover:bg-white/15`;

// What is in the wallet, with the buttons to fill and to use it.
export function Balance({ balancePaise, className = "mb-4" }: { balancePaise: number; className?: string }) {
  const [open, setOpen] = useState<"buy" | "pay" | null>(null);
  return (
    <>
      <div className={`${className} flex shrink-0 flex-wrap items-center justify-between gap-4 rounded-xl bg-brand p-4 text-white`}>
        <div>
          <p className="text-sm text-white/85">Balance</p>
          <p className="text-3xl font-bold tabular-nums">{formatRupees(balancePaise)}</p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => setOpen("buy")} className={balancePaise > 0 ? second : first}>
            Buy coupons
          </button>
          <button type="button" onClick={() => setOpen("pay")} className={balancePaise > 0 ? first : second}>
            Pay
          </button>
        </div>
      </div>
      {open === "buy" && <BuyCouponDialog onClose={() => setOpen(null)} />}
      {open === "pay" && <PayDialog balancePaise={balancePaise} onClose={() => setOpen(null)} />}
    </>
  );
}
