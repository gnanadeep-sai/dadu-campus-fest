import { formatRupees } from "@fest/shared";
import { useState } from "react";
import { mainButton, panel, plainButton } from "../../components/styles";
import { BuyCouponDialog } from "./BuyCouponDialog";
import { PayDialog } from "./PayDialog";

// What is in the wallet, with the buttons to fill and to use it.
export function Balance({ balancePaise, className = "mb-4" }: { balancePaise: number; className?: string }) {
  const [open, setOpen] = useState<"buy" | "pay" | null>(null);
  return (
    <>
      <div className={`${panel} ${className} flex shrink-0 flex-wrap items-center justify-between gap-4 p-4 md:flex-row`}>
        <div>
          <p className="text-sm text-ink-soft">Balance</p>
          <p className="text-3xl font-bold tabular-nums">{formatRupees(balancePaise)}</p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => setOpen("buy")} className={balancePaise > 0 ? plainButton : mainButton}>
            Buy coupons
          </button>
          <button type="button" onClick={() => setOpen("pay")} className={balancePaise > 0 ? mainButton : plainButton}>
            Pay
          </button>
        </div>
      </div>
      {open === "buy" && <BuyCouponDialog onClose={() => setOpen(null)} />}
      {open === "pay" && <PayDialog balancePaise={balancePaise} onClose={() => setOpen(null)} />}
    </>
  );
}
