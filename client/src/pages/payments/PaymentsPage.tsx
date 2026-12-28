import { formatRupees, type Sale } from "@fest/shared";
import { useConfirm } from "../../components/ConfirmDialog";
import { fittedPage, pageTitle, toolbarButton } from "../../components/styles";
import { useRefund, useSales } from "../../lib/wallet";
import { RefreshButton } from "./RefreshButton";
import { SalesList } from "./SalesList";
import { StallCode } from "./StallCode";

// For stalls and clubs: the code that buyers scan, and what came in.
export function PaymentsPage() {
  const { dataUpdatedAt, errorUpdatedAt } = useSales();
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
        <h1 className="text-xl font-bold">Payments</h1>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-4 md:flex-row">
        <StallCode />
        <SalesList
          title="Received"
          corner={<RefreshButton updatedAt={Math.max(dataUpdatedAt, errorUpdatedAt)} />}
          problem={refund.error?.message}
          action={(sale) => (
            <button type="button" disabled={refund.isPending} onClick={() => askRefund(sale)} className={toolbarButton}>
              Refund
            </button>
          )}
        />
      </div>
    </section>
  );
}
