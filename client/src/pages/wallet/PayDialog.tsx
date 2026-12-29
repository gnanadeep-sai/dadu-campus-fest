import { formatRupees, LIMITS, MAX_BALANCE_PAISE, paymentNumber, type Stall, stallCodeSchema } from "@fest/shared";
import { useRef, useState } from "react";
import { Dialog } from "../../components/Dialog";
import { HoldButton } from "../../components/HoldButton";
import { PaidMessage } from "../../components/PaidMessage";
import { QrCamera } from "../../components/QrCamera";
import { field, mainButton, plainButton } from "../../components/styles";
import { TextBox } from "../../components/TextBox";
import { readRupees } from "../../lib/money";
import { useFindStall, usePayStall } from "../../lib/wallet";
import { BuyCouponDialog } from "./BuyCouponDialog";
import { TooLittle } from "./TooLittle";

// Three steps in one popup: whose stall, how much, paid. The first is skipped when the stall was
// chosen from the list. With an empty wallet, buying coupons comes before all of them.
export function PayDialog({ stall: chosen, balancePaise, onClose }: { stall?: Stall; balancePaise: number; onClose: () => void }) {
  const [stall, setStall] = useState<Stall | null>(chosen ?? null);
  const [buying, setBuying] = useState(false);
  const pay = usePayStall();
  const paid = pay.data;
  return (
    <>
      <Dialog title={paid ? "Paid" : stall ? `Pay ${stall.name}` : "Pay a stall"} nothingToLose onClose={onClose}>
        {(close) =>
          !paid && balancePaise === 0 ? (
            <>
              <TooLittle balancePaise={0} onBuy={() => setBuying(true)} />
              <div className="mt-5 flex justify-end">
                <button type="button" onClick={close} className={plainButton}>
                  Cancel
                </button>
              </div>
            </>
          ) : paid ? (
            <>
              <PaidMessage
                amount={formatRupees(paid.amountPaise)}
                details={`to ${paid.stall}${paid.note ? ` for ${paid.note}` : ""}`}
                after={`Payment ${paymentNumber(paid.id)} · ${formatRupees(paid.balanceAfterPaise)} left`}
              />
              <div className="flex justify-end">
                <button type="button" onClick={close} className={mainButton}>
                  Done
                </button>
              </div>
            </>
          ) : stall ? (
            <AmountStep stall={stall} balancePaise={balancePaise} pay={pay} onBuy={() => setBuying(true)} onCancel={close} />
          ) : (
            <StallStep onFound={setStall} onCancel={close} />
          )
        }
      </Dialog>
      {buying && <BuyCouponDialog onClose={() => setBuying(false)} />}
    </>
  );
}

function StallStep({ onFound, onCancel }: { onFound: (stall: Stall) => void; onCancel: () => void }) {
  const [typed, setTyped] = useState("");
  const [notAStall, setNotAStall] = useState(false);
  const find = useFindStall();
  // The camera sees the same QR many times a second, so a repeat is ignored.
  const last = useRef("");

  function look(text: string) {
    if (find.isPending || last.current === text) return;
    last.current = text;
    const code = stallCodeSchema.safeParse(text);
    setNotAStall(!code.success);
    find.reset();
    if (code.success) find.mutate(code.data, { onSuccess: onFound });
  }

  function type(text: string) {
    const digits = text.replace(/\D/g, "").slice(0, 4);
    setTyped(digits);
    if (digits.length === 4) {
      last.current = ""; // typing the same code again tries again
      look(digits);
    }
  }

  const problem = notAStall ? "This is not a stall's code." : find.error?.message;
  return (
    <>
      <p className="mt-1 mb-4 text-sm text-ink-soft">Point the camera at the stall's QR code.</p>
      <QrCamera onRead={look} />
      <label className="mt-4 block text-sm font-medium">
        Or type the stall's 4 digits
        <input
          value={typed}
          inputMode="numeric"
          autoComplete="off"
          placeholder="0000"
          disabled={find.isPending}
          onChange={(event) => type(event.target.value)}
          className={`${field} text-center text-2xl font-bold tracking-[0.4em] tabular-nums placeholder:text-ink-faint/40`}
        />
      </label>
      {problem && (
        <p role="alert" className="mt-3 text-sm text-danger-ink">
          {problem}
        </p>
      )}
      <div className="mt-5 flex justify-end">
        <button type="button" onClick={onCancel} className={plainButton}>
          Cancel
        </button>
      </div>
    </>
  );
}

interface AmountStepProps {
  stall: Stall;
  balancePaise: number;
  pay: ReturnType<typeof usePayStall>;
  onBuy: () => void;
  onCancel: () => void;
}

function AmountStep({ stall, balancePaise, pay, onBuy, onCancel }: AmountStepProps) {
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  // One key per payment: holding the button again after an error can never pay twice.
  const [requestKey, setRequestKey] = useState(() => crypto.randomUUID());
  const paise = readRupees(amount);
  const possible = paise !== undefined && paise >= 100 && paise <= MAX_BALANCE_PAISE;
  const enough = paise === undefined || paise <= balancePaise;

  function change(set: (text: string) => void, text: string) {
    set(text);
    setRequestKey(crypto.randomUUID());
    pay.reset();
  }

  return (
    <form onSubmit={(event) => event.preventDefault()} className="mt-4">
      <label className="block text-sm font-medium">
        Price in rupees
        <input
          autoFocus
          inputMode="decimal"
          autoComplete="off"
          value={amount}
          maxLength={9}
          disabled={pay.isPending}
          onChange={(event) => change(setAmount, event.target.value)}
          className={`${field} text-2xl font-bold tabular-nums`}
        />
      </label>
      {enough ? (
        <p className={`mt-2 text-sm ${possible || amount === "" ? "text-ink-soft" : "text-danger-ink"}`}>
          {possible || amount === "" ? `You have ${formatRupees(balancePaise)}.` : "Enter a price from ₹1."}
        </p>
      ) : (
        <TooLittle balancePaise={balancePaise} onBuy={onBuy} />
      )}
      <label className="mt-4 block text-sm font-medium">
        What for (optional)
        <TextBox
          value={note}
          limit={LIMITS.paymentNote}
          autoComplete="off"
          disabled={pay.isPending}
          onText={(text) => change(setNote, text)}
        />
      </label>
      {pay.isError && (
        <p role="alert" className="mt-3 text-sm text-danger-ink">
          {pay.error.message}
        </p>
      )}
      <div className="mt-5 flex justify-end gap-2">
        <button type="button" disabled={pay.isPending} onClick={onCancel} className={plainButton}>
          Cancel
        </button>
        <HoldButton
          label={pay.isPending ? "Paying…" : possible && enough ? `Hold to pay ${formatRupees(paise)}` : "Hold to pay"}
          disabled={!possible || !enough || pay.isPending}
          onHeld={() => possible && pay.mutate({ code: stall.code, amountPaise: paise, note, requestKey })}
        />
      </div>
    </form>
  );
}
