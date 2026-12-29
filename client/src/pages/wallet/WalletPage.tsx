import { formatRupees, LINES_PER_PAGE, type WalletLine } from "@fest/shared";
import { Pager } from "../../components/Pager";
import { fittedPage, mainButton, pageTitle, panel, panelScroll } from "../../components/styles";
import { usePages } from "../../components/usePages";
import { formatDay, formatTime } from "../../lib/time";
import { useWallet } from "../../lib/wallet";
import { Balance } from "./Balance";

export function WalletPage() {
  const { page, openPage, top, rows } = usePages();
  const wallet = useWallet(page);

  if (wallet.isPending) return <p role="status">Loading…</p>;
  if (!wallet.data) {
    return (
      <div role="alert">
        <p>Could not load your wallet.</p>
        <button type="button" onClick={() => wallet.refetch()} className={`${mainButton} mt-3`}>
          Try again
        </button>
      </div>
    );
  }
  const { balancePaise, lines, pages, total } = wallet.data;
  return (
    <section data-own-scroll className={fittedPage}>
      <div className={pageTitle}>
        <h1 className="text-xl font-bold">Wallet</h1>
      </div>
      <Balance balancePaise={balancePaise} />
      <div ref={top} className={`${panel} scroll-mt-4 md:flex md:flex-1`}>
        <h2 className="shrink-0 border-b border-line px-4 py-3 font-semibold">History</h2>
        <div ref={rows} className={panelScroll}>
          {lines.length === 0 && <p className="p-4 text-ink-soft">Buy a coupon to start. The money is pretend.</p>}
          <ul className="divide-y divide-line">
            {lines.map((line) => (
              <Line key={line.id} line={line} />
            ))}
          </ul>
        </div>
        {pages > 1 && (
          <div className="flex shrink-0 justify-end border-t border-line px-3 py-1.5 text-sm">
            <Pager page={wallet.data.page} pages={pages} total={total} perPage={LINES_PER_PAGE} onPage={openPage} />
          </div>
        )}
      </div>
    </section>
  );
}

function Line({ line }: { line: WalletLine }) {
  const title = { coupon: "Coupon", payment: line.seller, refund: `Refund from ${line.seller}` }[line.kind];
  return (
    <li className="flex items-center justify-between gap-4 px-4 py-3 text-sm">
      <div className="min-w-0">
        <p className="font-medium wrap-break-word">{title}</p>
        <p className="text-ink-soft wrap-break-word">
          {line.note && `${line.note} · `}
          {formatDay(line.createdAt)}, {formatTime(line.createdAt)}
        </p>
      </div>
      <div className="shrink-0 text-right tabular-nums">
        <p className={`font-medium ${line.amountPaise > 0 ? "text-brand-ink" : ""}`}>
          {line.amountPaise > 0 ? "+" : "−"}
          {formatRupees(Math.abs(line.amountPaise))}
        </p>
        <p className="text-ink-soft">{formatRupees(line.balanceAfterPaise)}</p>
      </div>
    </li>
  );
}
