import { formatRupees, MAX_BALANCE_PAISE, type Sale } from "@fest/shared";
import { type FormEvent, useState } from "react";
import { Badge } from "../bookings/Badge";
import { useConfirm } from "../../components/ConfirmDialog";
import { fittedPage, mainButton, pageTitle, panel, panelScroll, toolbarButton, toolbarSearch } from "../../components/styles";
import { readRupees } from "../../lib/money";
import { formatDay, formatTime } from "../../lib/time";
import { useRefund, useSales } from "../../lib/wallet";
import { ChargeDialog } from "./ChargeDialog";

// For stalls and clubs: type the price, scan the buyer's QR, and see what came in.
export function PaymentsPage() {
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [charging, setCharging] = useState<{ amountPaise: number; note: string } | null>(null);
  const paise = readRupees(amount);
  const valid = paise !== undefined && paise >= 100 && paise <= MAX_BALANCE_PAISE;

  function submit(event: FormEvent) {
    event.preventDefault();
    if (valid) setCharging({ amountPaise: paise, note });
  }

  return (
    <section data-own-scroll className={fittedPage}>
      <div className={pageTitle}>
        <h1 className="text-xl font-bold">Payments</h1>
      </div>
      <form onSubmit={submit} className={`${panel} mb-4 shrink-0 p-4`}>
        <div className="flex flex-wrap items-end gap-3 text-sm">
          <label className="w-28 font-medium">
            Price (₹)
            <input
              inputMode="decimal"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              placeholder="80"
              className={`${toolbarSearch} mt-1 font-normal`}
            />
          </label>
          <label className="min-w-40 flex-1 font-medium">
            What for (optional)
            <input
              value={note}
              maxLength={80}
              onChange={(event) => setNote(event.target.value)}
              placeholder="Masala dosa"
              className={`${toolbarSearch} mt-1 font-normal`}
            />
          </label>
          <button type="submit" disabled={!valid} className={`${mainButton} h-10 max-sm:w-full`}>
            Scan QR
          </button>
        </div>
        {amount !== "" && !valid && (
          <p className="mt-2 text-sm text-danger-ink">Enter a price from ₹1 to {formatRupees(MAX_BALANCE_PAISE)}.</p>
        )}
      </form>
      <SalesList />
      {charging && (
        <ChargeDialog
          {...charging}
          onPaid={() => {
            setAmount("");
            setNote("");
          }}
          onClose={() => setCharging(null)}
        />
      )}
    </section>
  );
}

function SalesList() {
  const sales = useSales();
  const refund = useRefund();
  const confirm = useConfirm();

  async function askRefund(sale: Sale) {
    const question = {
      title: `Refund ${formatRupees(sale.amountPaise)} to ${sale.buyer}?`,
      details: ["The whole amount goes back to their wallet."],
      action: "Hold to refund",
      hold: true,
      danger: true,
    };
    if (await confirm(question)) refund.mutate(sale.id);
  }

  return (
    <div className={`${panel} md:flex md:flex-1`}>
      <div className="flex shrink-0 items-center justify-between gap-4 border-b border-line px-4 py-3">
        <h2 className="font-semibold">Received</h2>
        {sales.data && (
          <p className="text-sm text-ink-soft tabular-nums">
            {sales.data.count.toLocaleString("en-IN")} {sales.data.count === 1 ? "payment" : "payments"} ·{" "}
            <span className="font-semibold text-ink">{formatRupees(sales.data.takenPaise)}</span>
          </p>
        )}
      </div>
      <div className={panelScroll}>
        {refund.isError && (
          <p role="alert" className="border-b border-line bg-danger-tint px-4 py-3 text-sm text-danger-ink">
            {refund.error.message}
          </p>
        )}
        {sales.isPending && (
          <p role="status" className="p-4">
            Loading…
          </p>
        )}
        {sales.isError && !sales.data && (
          <div role="alert" className="p-4">
            <p>Could not load the payments.</p>
            <button type="button" onClick={() => sales.refetch()} className={`${mainButton} mt-3`}>
              Try again
            </button>
          </div>
        )}
        {sales.data?.sales.length === 0 && <p className="p-4 text-ink-soft">No payments yet.</p>}
        <ul className="divide-y divide-line">
          {sales.data?.sales.map((sale) => (
            <li key={sale.id} className="flex items-center justify-between gap-4 px-4 py-3 text-sm">
              <div className="min-w-0">
                <p className="font-medium wrap-break-word">{sale.buyer}</p>
                <p className="text-ink-soft wrap-break-word">
                  {sale.note && `${sale.note} · `}
                  {formatDay(sale.createdAt)}, {formatTime(sale.createdAt)}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-3">
                <span className={`font-medium tabular-nums ${sale.refunded ? "text-ink-soft line-through" : ""}`}>
                  {formatRupees(sale.amountPaise)}
                </span>
                {sale.refunded ? (
                  <Badge look="quiet" label="Refunded" />
                ) : (
                  <button type="button" disabled={refund.isPending} onClick={() => askRefund(sale)} className={toolbarButton}>
                    Refund
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
