import { type CurrentUser, formatRupees, LINES_PER_PAGE, type WalletLine } from "@fest/shared";
import { useSearchParams } from "react-router";
import { Loading } from "../../components/Loading";
import { Pager } from "../../components/Pager";
import { fittedPage, pageTitle, panel, panelScroll, rowTexts } from "../../components/styles";
import { SectionTabs, tabLook, tabRow } from "../../components/Tabs";
import { usePages } from "../../components/usePages";
import { formatMoment } from "../../lib/time";
import { useWallet } from "../../lib/wallet";
import { Balance } from "./Balance";
import { lineNumber, lineTitle, signedAmount } from "./lineTexts";
import { StallList } from "./StallList";

const tabs = [
  { id: "stalls", label: "Stalls" }, // first, because paying is what people come for
  { id: "history", label: "History" },
] as const;

export function WalletPage({ user }: { user: CurrentUser }) {
  const { page, openPage, top, rows } = usePages();
  const wallet = useWallet(page);
  // The tab is in the address (/wallet?tab=history), so the home page can link to the history.
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") === "history" ? "history" : "stalls";

  const title = (
    <>
      <div className={pageTitle}>
        <h1 className="text-xl font-bold">{user.permissions.canManageUsers ? "Money" : "Wallet"}</h1>
        <SectionTabs user={user} of="wallet" />
      </div>
    </>
  );
  if (!wallet.data) {
    return (
      <section>
        {title}
        <Loading what="your wallet" failed={wallet.isError} onRetry={wallet.refetch} />
      </section>
    );
  }
  const { balancePaise, lines, pages, total } = wallet.data;
  return (
    <section data-own-scroll className={fittedPage}>
      {title}
      <Balance balancePaise={balancePaise} />
      <div ref={top} className={`${panel} scroll-mt-4 md:flex`}>
        <div className={`${tabRow} border-line px-4`}>
          {tabs.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              aria-pressed={tab === id}
              onClick={() => setParams(id === "history" ? { tab: id } : {}, { replace: true })}
              className={tabLook(tab === id)}
            >
              {label}
            </button>
          ))}
        </div>
        {/* The key starts each list at its top */}
        <div key={tab} ref={rows} className={panelScroll}>
          {tab === "stalls" ? (
            <StallList balancePaise={balancePaise} />
          ) : (
            <>
              {lines.length === 0 && <p className="p-4 text-ink-soft">No payments yet. Buy a coupon to start.</p>}
              <ul className="divide-y divide-line">
                {lines.map((line) => (
                  <Line key={line.id} line={line} />
                ))}
              </ul>
            </>
          )}
        </div>
        {tab === "history" && pages > 1 && (
          <div className="flex shrink-0 justify-end border-t border-line px-3 py-1.5 text-sm">
            <Pager page={wallet.data.page} pages={pages} total={total} perPage={LINES_PER_PAGE} onPage={openPage} />
          </div>
        )}
      </div>
    </section>
  );
}

function Line({ line }: { line: WalletLine }) {
  return (
    <li className="flex items-center gap-4 px-4 py-3 text-sm">
      <p className="w-13 shrink-0 text-ink-soft tabular-nums">{lineNumber(line)}</p>
      <div className={`${rowTexts} flex-1 xl:grid-cols-2`}>
        <p className="font-medium wrap-break-word">{lineTitle(line)}</p>
        <p className="text-ink-soft wrap-break-word">
          {line.note && `${line.note} · `}
          {formatMoment(line.createdAt)}
        </p>
      </div>
      <div className="shrink-0 text-right tabular-nums xl:flex xl:*:w-28">
        <p className={`font-medium ${line.amountPaise > 0 ? "text-brand-ink" : ""}`}>
          {signedAmount(line)}
        </p>
        <p className="text-ink-soft">{formatRupees(line.balanceAfterPaise)}</p>
      </div>
    </li>
  );
}
