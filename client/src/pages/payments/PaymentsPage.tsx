import { formatRupees, paymentNumber, type Sale } from "@fest/shared";
import { Badge } from "../bookings/Badge";
import { useConfirm } from "../../components/ConfirmDialog";
import { fittedPage, mainButton, pageTitle, panel, panelScroll, toolbarButton } from "../../components/styles";
import { formatDay, formatTime } from "../../lib/time";
import { useRefund, useSales } from "../../lib/wallet";
import { StallCode } from "./StallCode";

// How recent a payment must be to light up when it appears.
const NEW_MS = 15_000;

// For stalls and clubs: the code that buyers scan, and what came in.
export function PaymentsPage() {
  return (
    <section data-own-scroll className={fittedPage}>
      <div className={pageTitle}>
        <h1 className="text-xl font-bold">Payments</h1>
      </div>
      <StallCode />
      <SalesList />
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
        {sales.data?.sales.length === 0 && <p className="p-4 text-ink-soft">No payments yet. They appear here within a few seconds.</p>}
        <ul className="divide-y divide-line">
          {sales.data?.sales.map((sale) => (
            <li
              key={sale.id}
              className={`flex items-center justify-between gap-4 px-4 py-3 text-sm ${Date.now() - Date.parse(sale.createdAt) < NEW_MS ? "animate-arrived" : ""}`}
            >
              <div className="min-w-0">
                <p className="font-medium wrap-break-word">{sale.buyer}</p>
                <p className="text-ink-soft wrap-break-word">
                  <span className="font-medium tabular-nums">{paymentNumber(sale.id)}</span> · {sale.note && `${sale.note} · `}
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
