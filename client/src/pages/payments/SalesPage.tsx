import { type CurrentUser, formatRupees, type Sale } from "@fest/shared";
import { useState } from "react";
import { useConfirm } from "../../components/ConfirmDialog";
import { ArrowIcon } from "../../components/icons";
import { Loading } from "../../components/Loading";
import { fittedPage, pageTitle, panel, toolbarButton } from "../../components/styles";
import { SectionTabs } from "../../components/Tabs";
import { useEarnings, useRefund } from "../../lib/wallet";
import { SalesList } from "./SalesList";
import { StallCode } from "./StallCode";

// For stalls: the code that buyers scan, what they earned, and what came in.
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
        <h1 className="text-xl font-bold">{user.permissions.canManageUsers ? "Money" : "Sales"}</h1>
        <SectionTabs user={user} of="payments" />
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-4 md:flex-row">
        <StallCode />
        <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-4">
          <Totals />
          {user.permissions.canManageEvents && <p className="shrink-0 text-sm text-ink-soft">Only payments with your stall code. What event passes earned is on each event's page.</p>}
          <SalesList
            title="Received"
            problem={refund.error}
            action={(sale) => (
              <button type="button" disabled={refund.isPending} onClick={() => askRefund(sale)} className={toolbarButton}>
                {refund.isPending && refund.variables === sale.id ? "Refunding…" : "Refund"}
              </button>
            )}
          />
        </div>
      </div>
    </section>
  );
}

// Closed until someone opens it, because buyers stand in front of this screen.
// Refunds are taken off the first two.
function Totals() {
  const [open, setOpen] = useState(false);
  return (
    <div className={`${panel} shrink-0`}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className={`flex w-full items-center justify-between gap-4 px-4 py-3 text-left font-semibold hover:bg-subtle ${open ? "rounded-t-xl" : "rounded-xl"}`}>
        Total sales
        <span className={`text-ink-soft motion-safe:transition-transform ${open ? "rotate-180" : ""}`}>
          <ArrowIcon direction="down" />
        </span>
      </button>
      {open && <Sums />}
    </div>
  );
}

function Sums() {
  const { data, isError, refetch } = useEarnings();
  if (!data) return <Loading what="your earnings" failed={isError} onRetry={refetch} inPanel />;
  const sums = [
    { label: "Earned", value: formatRupees(data.totalPaise - data.refundedPaise) },
    { label: "Payments", value: (data.payments - data.refunds).toLocaleString("en-IN") },
    { label: "Refunded", value: formatRupees(data.refundedPaise) },
  ];
  return (
    <dl className="flex flex-wrap gap-x-8 gap-y-2 border-t border-line px-4 py-3">
      {sums.map(({ label, value }) => (
        <div key={label}>
          <dt className="text-sm text-ink-soft">{label}</dt>
          <dd className="text-xl font-bold tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
