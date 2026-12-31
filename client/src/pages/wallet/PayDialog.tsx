import { formatRupees, LIMITS, MAX_BALANCE_PAISE, paymentNumber, type Stall, stallCodeSchema } from "@fest/shared";
import { useRef, useState } from "react";
import { Dialog } from "../../components/Dialog";
import { type HeldAt, HoldButton } from "../../components/HoldButton";
import { PaidMessage } from "../../components/PaidMessage";
import { QrCamera } from "../../components/QrCamera";
import { field, mainButton, plainButton } from "../../components/styles";
import { TextBox } from "../../components/TextBox";
import { onlyAmount, readRupees } from "../../lib/money";
import { useFindStall, usePayStall } from "../../lib/wallet";
import { BuyCouponDialog } from "./BuyCouponDialog";
import { LastPurchase } from "./LastPurchase";
import { TooLittle } from "./TooLittle";

// Three steps in one popup: whose stall, how much, paid. The first is skipped when the stall was
// chosen from the list. With an empty wallet, buying coupons comes before all of them.
export function PayDialog({ stall: chosen, balancePaise, onClose }: { stall?: Stall; balancePaise: number; onClose: () => void }) {
  const [stall, setStall] = useState<Stall | null>(chosen ?? null);
  const [buying, setBuying] = useState(false);
  const [heldAt, setHeldAt] = useState<HeldAt | null>(null);
  const pay = usePayStall();
  const paid = pay.data;
  return (
    <>
      <Dialog
        title={paid ? "Paid" : stall ? `Paying ${stall.name}` : "Pay a stall"}
        above={
          stall && !paid && (
            <span aria-hidden="true" className="mx-auto flex size-14 items-center justify-center rounded-full bg-brand text-2xl font-semibold text-white">
              {stall.name.charAt(0).toUpperCase()}
            </span>
          )
        }
        nothingToLose
        onClose={onClose}
      >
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
            <PaidMessage
              amount={formatRupees(paid.amountPaise)}
              details={`to ${paid.stall}${paid.note ? ` for ${paid.note}` : ""}`}
              after={`Payment ${paymentNumber(paid.id)} · ${formatRupees(paid.balanceAfterPaise)} left`}
              from={heldAt}
            >
              <div className="flex justify-end">
                <button type="button" onClick={close} className={mainButton}>
                  Done
                </button>
              </div>
            </PaidMessage>
          ) : stall ? (
            <AmountStep stall={stall} balancePaise={balancePaise} pay={pay} onHeld={setHeldAt} onBuy={() => setBuying(true)} onCancel={close} />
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
  onHeld: (at: HeldAt) => void;
  onBuy: () => void;
  onCancel: () => void;
}

function AmountStep({ stall, balancePaise, pay, onHeld, onBuy, onCancel }: AmountStepProps) {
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
    <form onSubmit={(event) => event.preventDefault()}>
      <div className="text-center text-sm text-ink-soft">
        <p className="tabular-nums">Stall code {stall.code}</p>
        <LastPurchase from={{ stall: stall.code }} />
      </div>
      <label className="mx-auto mt-5 flex w-fit cursor-text items-center border-b-2 border-transparent px-1 text-5xl font-bold focus-within:border-brand">
        <span aria-hidden="true" className="mr-1 text-4xl">
          ₹
        </span>
        {/* The hidden copy of the number makes the box as wide as what is typed, so it stays centred. */}
        <span className="grid tabular-nums *:col-start-1 *:row-start-1">
          <span aria-hidden="true" className="invisible pr-0.5">
            {amount || "0"}
          </span>
          <input
            autoFocus
            size={1}
            aria-label="Price in rupees"
            inputMode="decimal" // phones open their number keypad
            autoComplete="off"
            placeholder="0"
            value={amount}
            disabled={pay.isPending}
            onChange={(event) => {
              const typed = onlyAmount(event.target.value);
              if (typed !== undefined) change(setAmount, typed);
            }}
            className="w-0 min-w-full bg-transparent caret-brand outline-none placeholder:text-ink-faint/50"
          />
        </span>
      </label>
      <div className="mx-auto mt-4 max-w-72">
        <TextBox
          aria-label="Description"
          value={note}
          limit={LIMITS.paymentNote}
          placeholder="Add a description"
          autoComplete="off"
          disabled={pay.isPending}
          onText={(text) => change(setNote, text)}
          look="w-full rounded-lg bg-subtle px-3 py-2 text-center placeholder:text-ink-soft"
        />
      </div>
      {enough ? (
        <p className={`mt-4 text-center text-sm tabular-nums ${possible || amount === "" ? "text-ink-soft" : "text-danger-ink"}`}>
          {possible || amount === "" ? `Current Balance: ${formatRupees(balancePaise)}` : "Enter a price from ₹1."}
        </p>
      ) : (
        <TooLittle balancePaise={balancePaise} onBuy={onBuy} />
      )}
      {pay.isError && (
        <p role="alert" className="mt-3 text-sm text-danger-ink">
          {pay.error.message}
        </p>
      )}
      <div className="mt-5 flex gap-2 *:grow *:px-3">
        <button type="button" disabled={pay.isPending} onClick={onCancel} className={plainButton}>
          Cancel
        </button>
        <HoldButton
          label={pay.isPending ? "Paying…" : possible && enough ? `Hold to pay ${formatRupees(paise)}` : "Hold to pay"}
          disabled={!possible || !enough || pay.isPending}
          onHeld={(at) => {
            if (!possible) return;
            onHeld(at);
            pay.mutate({ code: stall.code, amountPaise: paise, note, requestKey });
          }}
        />
      </div>
    </form>
  );
}
