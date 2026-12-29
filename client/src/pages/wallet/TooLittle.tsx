import { formatRupees } from "@fest/shared";
import { mainButton } from "../../components/styles";

// In a popup where the wallet does not have enough. Buying opens over it, so nothing has to be
// chosen or typed again.
export function TooLittle({ balancePaise, onBuy }: { balancePaise: number; onBuy: () => void }) {
  return (
    <div role="status" className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-brand-tint p-3 text-sm text-brand-ink">
      <p>{balancePaise === 0 ? "Your wallet is empty." : `You have only ${formatRupees(balancePaise)}.`}</p>
      <button type="button" onClick={onBuy} className={mainButton}>
        Buy coupons
      </button>
    </div>
  );
}
