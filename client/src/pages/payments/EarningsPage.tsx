import { type CurrentUser, formatRupees } from "@fest/shared";
import { fittedPage, mainButton, pageTitle, panel } from "../../components/styles";
import { useEarnings } from "../../lib/wallet";
import { SalesList } from "./SalesList";

const count = (n: number) => n.toLocaleString("en-IN");

// What a stall has earned in the whole fest, and the payments behind it. Refunding is on the
// Payments page.
export function EarningsPage({ user }: { user: CurrentUser }) {
  const { data, isError, refetch } = useEarnings();
  return (
    <section data-own-scroll className={fittedPage}>
      <div className={pageTitle}>
        <h1 className="text-xl font-bold">Earnings</h1>
      </div>
      {data ? (
        <div className="grid shrink-0 gap-4 md:grid-cols-2">
          <Sum
            title="Net earnings"
            net={formatRupees(data.totalPaise - data.refundedPaise)}
            lines={[
              ["Total earnings", formatRupees(data.totalPaise)],
              ["Refunds", formatRupees(data.refundedPaise)],
            ]}
          />
          <Sum
            title="Net payments"
            net={count(data.payments - data.refunds)}
            lines={[
              ["Total payments", count(data.payments)],
              ["Refunds", count(data.refunds)],
            ]}
          />
        </div>
      ) : isError ? (
        <div role="alert">
          <p>Could not load your earnings.</p>
          <button type="button" onClick={() => refetch()} className={`${mainButton} mt-3`}>
            Try again
          </button>
        </div>
      ) : (
        <p role="status">Loading…</p>
      )}
      {user.permissions.canManageEvents && <p className="mt-3 shrink-0 text-sm text-ink-soft">Only payments with your stall code. What event passes earned is on each event's page.</p>}
      <div className="mt-4 flex min-h-0 flex-1 flex-col">
        <SalesList title="Payment history" />
      </div>
    </section>
  );
}

function Sum({ title, net, lines }: { title: string; net: string; lines: [string, string][] }) {
  return (
    <div className={`${panel} p-4`}>
      <h2 className="text-sm font-medium text-ink-soft">{title}</h2>
      <p className="mt-1 text-3xl font-bold tabular-nums">{net}</p>
      <dl className="mt-4 space-y-2 border-t border-line pt-3 text-sm">
        {lines.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-4">
            <dt className="text-ink-soft">{label}</dt>
            <dd className="font-medium tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
