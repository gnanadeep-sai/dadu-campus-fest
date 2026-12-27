import { formatRupees, PAY_QR_PREFIX, type Wallet } from "@fest/shared";
import { useEffect, useState } from "react";
import { Dialog } from "../../components/Dialog";
import { PaidMessage } from "../../components/PaidMessage";
import { QrCode } from "../../components/QrCode";
import { mainButton, plainButton } from "../../components/styles";
import { usePayCode } from "../../lib/wallet";

// Shows a QR that can pay once. The page asks for the wallet every 2 seconds meanwhile, and the
// payment that carries this code's id tells us it was used.
export function PayDialog({ wallet, onClose }: { wallet: Wallet; onClose: () => void }) {
  const { data: payCode, isFetching, isError, refetch } = usePayCode();
  const [now, setNow] = useState(Date.now);
  const payment = wallet.lines.find(({ payCodeId }) => payCode && payCodeId === payCode.id);
  const paid = payment !== undefined;
  const secondsLeft = payCode ? Math.max(0, Math.ceil((Date.parse(payCode.expiresAt) - now) / 1000)) : 0;

  useEffect(() => {
    if (paid) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [paid]);

  return (
    <Dialog title={paid ? "Paid" : "Show this to the stall"} onClose={onClose}>
      {(close) => (
        <>
          {payment ? (
            <PaidMessage
              amount={formatRupees(-payment.amountPaise)}
              details={`to ${payment.seller}${payment.note ? ` for ${payment.note}` : ""}`}
              after={`${formatRupees(payment.balanceAfterPaise)} left`}
            />
          ) : isError ? (
            <p role="alert" className="mt-4 text-sm text-danger-ink">
              Could not make a code. Check your connection.
            </p>
          ) : !payCode ? (
            <p role="status" className="mt-4">
              Loading…
            </p>
          ) : (
            <div className="mx-auto mt-4 max-w-64 text-center">
              {secondsLeft > 0 ? (
                <>
                  <QrCode text={PAY_QR_PREFIX + payCode.code} label="Payment code" />
                  <p className="mt-3 font-semibold tracking-wider tabular-nums">{payCode.code.match(/.{4}/g)?.join(" ")}</p>
                  <p className="mt-1 text-sm text-ink-soft tabular-nums">
                    Works once, for {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, "0")}
                  </p>
                </>
              ) : (
                <p className="py-8 text-ink-soft">This code has expired.</p>
              )}
            </div>
          )}
          <div className="mt-5 flex justify-end gap-2">
            <button type="button" onClick={close} className={paid ? mainButton : plainButton}>
              {paid ? "Done" : "Close"}
            </button>
            {!paid && (isError || (payCode && secondsLeft === 0)) && (
              <button type="button" disabled={isFetching} onClick={() => refetch()} className={mainButton}>
                New code
              </button>
            )}
          </div>
        </>
      )}
    </Dialog>
  );
}
