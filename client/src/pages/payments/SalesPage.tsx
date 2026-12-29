import { type CurrentUser, formatRupees, type Sale } from "@fest/shared";
import { useConfirm } from "../../components/ConfirmDialog";
import { fittedPage, pageTitle, panel, toolbarButton } from "../../components/styles";
import { SectionTabs } from "../../components/Tabs";
import { useEarnings, useRefund } from "../../lib/wallet";
import { RefreshButton } from "./RefreshButton";
import { SalesList } from "./SalesList";
import { StallCode } from "./StallCode";

// For stalls and clubs: the code that buyers scan, what they earned, and what came in.
export function SalesPage({ user }: { user: CurrentUser }) {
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
    <section data-own-scroll className={fittedPage}>
      <div className={pageTitle}>
        <h1 className="text-xl font-bold">Sales</h1>
      </div>
      <SectionTabs user={user} of="payments" />
      <div className="flex min-h-0 flex-1 flex-col gap-4 md:flex-row">
        <StallCode />
        <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-4">
          <Totals />
          {user.permissions.canManageEvents && <p className="shrink-0 text-sm text-ink-soft">Only payments with your stall code. What event passes earned is on each event's page.</p>}
          <SalesList
            title="Received"
            corner={(updatedAt) => <RefreshButton updatedAt={updatedAt} />}
            problem={refund.error?.message}
            action={(sale) => (
              <button type="button" disabled={refund.isPending} onClick={() => askRefund(sale)} className={toolbarButton}>
                Refund
              </button>
            )}
          />
        </div>
      </div>
    </section>
  );
}

// The whole fest so far. Refunds are taken off the first two.
function Totals() {
  const { data, isError } = useEarnings();
  const sums = data && [
    { label: "Earned", value: formatRupees(data.totalPaise - data.refundedPaise) },
    { label: "Payments", value: (data.payments - data.refunds).toLocaleString("en-IN") },
    { label: "Refunded", value: formatRupees(data.refundedPaise) },
  ];
  return (
    <div className={`${panel} shrink-0 px-4 py-3`}>
      {sums ? (
        <dl className="flex flex-wrap gap-x-8 gap-y-2">
          {sums.map(({ label, value }) => (
            <div key={label}>
              <dt className="text-sm text-ink-soft">{label}</dt>
              <dd className="text-xl font-bold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p role={isError ? "alert" : "status"} className="text-sm">
          {isError ? "Could not load your earnings." : "Loading…"}
        </p>
      )}
    </div>
  );
}
