import { formatRupees, LIMITS, LINES_PER_PAGE, paymentNumber, type Sale } from "@fest/shared";
import { type ReactNode, useState } from "react";
import { Loading } from "../../components/Loading";
import { Pager } from "../../components/Pager";
import { Problem } from "../../components/Problem";
import { panel, panelScroll, rowTexts, toolbarSearch } from "../../components/styles";
import { usePages } from "../../components/usePages";
import { useSettled } from "../../lib/activity";
import { formatMoment } from "../../lib/time";
import { useSales } from "../../lib/wallet";
import { Badge } from "../bookings/Badge";
import { NoteDialog } from "./NoteDialog";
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
  const [text, setText] = useState("");
  const search = useSettled(text).trim(); // only when the typing stops
  const { data, isError, refetch, dataUpdatedAt, errorUpdatedAt } = useSales(page, search);
  const [noting, setNoting] = useState<Sale | null>(null);

  return (
    <div ref={top} className={`${panel} @container min-w-0 scroll-mt-4 md:flex`}>
      <div className="flex min-h-14 shrink-0 items-center justify-between gap-x-4 gap-y-2 border-b @max-2xl:flex-wrap border-line py-2 pr-3 pl-4">
        <h2 className="font-semibold">{title}</h2>
        <input
          type="search"
          aria-label="Search the payments"
          placeholder="Search name, note, number or amount"
          value={text}
          maxLength={LIMITS.search}
          onChange={(event) => {
            setText(event.target.value);
            openPage(1);
          }}
          className={`${toolbarSearch} max-w-md text-sm @max-2xl:order-last @max-2xl:max-w-none`}
        />
        <RefreshButton updatedAt={Math.max(dataUpdatedAt, errorUpdatedAt)} />
      </div>
      <div ref={rows} className={panelScroll}>
        <Problem error={problem} />
        {data ? (
          <>
            {data.total === 0 && <p className="p-4 text-ink-soft">{search ? "No payment matches." : "No payments yet. They appear here within a few seconds."}</p>}
            <ul className="divide-y divide-line">
              {data.sales.map((sale) => (
                <li
                  key={sale.id}
                  className={`flex items-center gap-x-4 px-4 py-3 text-sm @max-2xl:flex-wrap ${Date.now() - Date.parse(sale.createdAt) < NEW_MS ? "animate-arrived" : ""}`}
                >
                  {/* In a narrow list it has its own line, and so do the buttons, because the texts need the width */}
                  <p className="w-13 shrink-0 text-ink-soft tabular-nums @max-2xl:w-full">{paymentNumber(sale.id)}</p>
                  <div className={`${rowTexts} flex-1 xl:grid-cols-2`}>
                    <p className="font-medium wrap-break-word">{sale.buyer}</p>
                    <p className="text-ink-soft wrap-break-word">
                      {sale.note && `${sale.note} · `}
                      {formatMoment(sale.createdAt)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-3 @max-2xl:w-full">
                    <button type="button" onClick={() => setNoting(sale)} className="h-10 text-right font-medium text-brand-ink @2xl:w-17 hover:underline @max-2xl:order-last @max-2xl:ml-auto">
                      {sale.ownNote ? "See note" : "Add note"}
                    </button>
                    <span className={`font-medium tabular-nums @2xl:min-w-16 @2xl:text-right ${sale.refunded ? "text-ink-soft line-through" : ""}`}>{formatRupees(sale.amountPaise)}</span>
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
      {data && data.total > 0 && (
        <div className="flex shrink-0 justify-end border-t border-line px-3 py-1.5 text-sm">
          <Pager page={data.page} pages={data.pages} total={data.total} perPage={LINES_PER_PAGE} onPage={openPage} />
        </div>
      )}
      {noting && <NoteDialog sale={noting} onClose={() => setNoting(null)} />}
    </div>
  );
}
