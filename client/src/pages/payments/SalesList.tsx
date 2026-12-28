import { formatRupees, paymentNumber, type Sale, SALES_SHOWN } from "@fest/shared";
import type { ReactNode } from "react";
import { mainButton, panel, panelScroll } from "../../components/styles";
import { formatDay, formatTime } from "../../lib/time";
import { useSales } from "../../lib/wallet";
import { Badge } from "../bookings/Badge";

// How recent a payment must be to light up when it appears.
const NEW_MS = 15_000;

interface SalesListProps {
  title: string;
  corner?: ReactNode; // beside the title
  problem?: string;
  action?: (sale: Sale) => ReactNode; // for payments that were not refunded
}

// What a stall took in, the newest first. The Payments and Earnings pages both show it.
export function SalesList({ title, corner, problem, action }: SalesListProps) {
  const { data, isPending, refetch } = useSales();
  return (
    <div className={`${panel} min-w-0 md:flex md:flex-1`}>
      <div className="flex min-h-14 shrink-0 items-center justify-between gap-4 border-b border-line py-2 pr-3 pl-4">
        <h2 className="font-semibold">{title}</h2>
        {corner}
      </div>
      <div className={panelScroll}>
        {problem && (
          <p role="alert" className="border-b border-line bg-danger-tint px-4 py-3 text-sm text-danger-ink">
            {problem}
          </p>
        )}
        {data ? (
          <>
            {data.length === 0 && <p className="p-4 text-ink-soft">No payments yet. They appear here within a few seconds.</p>}
            <ul className="divide-y divide-line">
              {data.map((sale) => (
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
                    <span className={`font-medium tabular-nums ${sale.refunded ? "text-ink-soft line-through" : ""}`}>{formatRupees(sale.amountPaise)}</span>
                    {sale.refunded ? <Badge look="quiet" label="Refunded" /> : action?.(sale)}
                  </div>
                </li>
              ))}
            </ul>
            {data.length === SALES_SHOWN && <p className="border-t border-line p-4 text-sm text-ink-soft">Only the newest {SALES_SHOWN} payments are listed.</p>}
          </>
        ) : isPending ? (
          <p role="status" className="p-4">
            Loading…
          </p>
        ) : (
          <div role="alert" className="p-4">
            <p>Could not load the payments.</p>
            <button type="button" onClick={() => refetch()} className={`${mainButton} mt-3`}>
              Try again
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
