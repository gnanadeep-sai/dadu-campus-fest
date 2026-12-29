import { formatRupees, paymentNumber, type Sale, LINES_PER_PAGE } from "@fest/shared";
import type { ReactNode } from "react";
import { Loading } from "../../components/Loading";
import { Pager } from "../../components/Pager";
import { Problem } from "../../components/Problem";
import { panel, panelScroll } from "../../components/styles";
import { usePages } from "../../components/usePages";
import { formatMoment } from "../../lib/time";
import { useSales } from "../../lib/wallet";
import { Badge } from "../bookings/Badge";
import { RefreshButton } from "./RefreshButton";

// How recent a payment must be to light up when it appears.
const NEW_MS = 15_000;

interface SalesListProps {
  title: string;
  problem: Error | null;
  action: (sale: Sale) => ReactNode; // for payments that were not refunded
}

// What a stall took in, the newest first. Shown on the Sales page.
export function SalesList({ title, problem, action }: SalesListProps) {
  const { page, openPage, top, rows } = usePages();
  const { data, isError, refetch, dataUpdatedAt, errorUpdatedAt } = useSales(page);

  return (
    <div ref={top} className={`${panel} min-w-0 scroll-mt-4 md:flex md:flex-1`}>
      <div className="flex min-h-14 shrink-0 items-center justify-between gap-4 border-b border-line py-2 pr-3 pl-4">
        <h2 className="font-semibold">{title}</h2>
        <RefreshButton updatedAt={Math.max(dataUpdatedAt, errorUpdatedAt)} />
      </div>
      <div ref={rows} className={panelScroll}>
        <Problem error={problem} />
        {data ? (
          <>
            {data.total === 0 && <p className="p-4 text-ink-soft">No payments yet. They appear here within a few seconds.</p>}
            <ul className="divide-y divide-line">
              {data.sales.map((sale) => (
                <li
                  key={sale.id}
                  className={`flex items-center justify-between gap-4 px-4 py-3 text-sm ${Date.now() - Date.parse(sale.createdAt) < NEW_MS ? "animate-arrived" : ""}`}
                >
                  <div className="min-w-0">
                    <p className="font-medium wrap-break-word">{sale.buyer}</p>
                    <p className="text-ink-soft wrap-break-word">
                      <span className="font-medium tabular-nums">{paymentNumber(sale.id)}</span> · {sale.note && `${sale.note} · `}
                      {formatMoment(sale.createdAt)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <span className={`font-medium tabular-nums ${sale.refunded ? "text-ink-soft line-through" : ""}`}>{formatRupees(sale.amountPaise)}</span>
                    {sale.refunded ? <Badge look="quiet" label="Refunded" /> : action(sale)}
                  </div>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <Loading what="the payments" failed={isError} onRetry={refetch} inPanel />
        )}
      </div>
      {data && data.pages > 1 && (
        <div className="flex shrink-0 justify-end border-t border-line px-3 py-1.5 text-sm">
          <Pager page={data.page} pages={data.pages} total={data.total} perPage={LINES_PER_PAGE} onPage={openPage} />
        </div>
      )}
    </div>
  );
}
