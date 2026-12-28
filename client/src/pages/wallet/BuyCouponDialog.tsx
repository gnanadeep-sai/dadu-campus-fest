import { formatRupees, MAX_COUPON_PAISE } from "@fest/shared";
import { type FormEvent, useState } from "react";
import { Dialog } from "../../components/Dialog";
import { field, mainButton, plainButton } from "../../components/styles";
import { readRupees } from "../../lib/money";
import { useBuyCoupon } from "../../lib/wallet";

const usual = ["200", "500", "1000"];

export function BuyCouponDialog({ onClose }: { onClose: () => void }) {
  const [amount, setAmount] = useState("200");
  // One key per amount: pressing the button twice, or again after an error, buys only once.
  const [requestKey, setRequestKey] = useState(() => crypto.randomUUID());
  const buy = useBuyCoupon();
  const paise = readRupees(amount);
  const valid = paise !== undefined && paise >= 100 && paise <= MAX_COUPON_PAISE;

  function choose(next: string) {
    setAmount(next);
    setRequestKey(crypto.randomUUID());
    buy.reset();
  }

  function submit(event: FormEvent, close: () => void) {
    event.preventDefault();
    if (valid) buy.mutate({ amountPaise: paise, requestKey }, { onSuccess: close });
  }

  return (
    <Dialog title="Buy coupons" nothingToLose onClose={onClose}>
      {(close) => (
        <form onSubmit={(event) => submit(event, close)} className="mt-4">
          <div className="grid grid-cols-3 gap-2">
            {usual.map((rupees) => (
              <button
                key={rupees}
                type="button"
                aria-pressed={amount === rupees}
                disabled={buy.isPending}
                onClick={() => choose(rupees)}
                className={`rounded-md border py-3 font-semibold ${
                  amount === rupees ? "border-brand-ink bg-brand-tint text-brand-ink" : "border-line-strong hover:bg-subtle"
                }`}
              >
                {formatRupees(Number(rupees) * 100)}
              </button>
            ))}
          </div>
          <label className="mt-4 block text-sm font-medium">
            Any amount, in rupees
            <input
              inputMode="decimal"
              value={amount}
              maxLength={9}
              disabled={buy.isPending}
              onChange={(event) => choose(event.target.value)}
              className={field}
            />
          </label>
          <p className={`mt-2 text-sm ${valid || amount === "" ? "text-ink-soft" : "text-danger-ink"}`}>
            From ₹1 to {formatRupees(MAX_COUPON_PAISE)}. It is pretend money, so nothing is really paid.
          </p>
          {buy.isError && (
            <p role="alert" className="mt-3 text-sm text-danger-ink">
              {buy.error.message}
            </p>
          )}
          <div className="mt-5 flex justify-end gap-2">
            <button type="button" onClick={close} className={plainButton}>
              Cancel
            </button>
            <button type="submit" disabled={!valid || buy.isPending} className={mainButton}>
              {buy.isPending ? "Buying…" : valid ? `Buy for ${formatRupees(paise)}` : "Buy"}
            </button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
