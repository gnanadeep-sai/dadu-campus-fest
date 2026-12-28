import { formatRupees } from "@fest/shared";
import { type FormEvent, useRef, useState } from "react";
import { Dialog } from "../../components/Dialog";
import { PaidMessage } from "../../components/PaidMessage";
import { QrCamera } from "../../components/QrCamera";
import { field, mainButton, plainButton } from "../../components/styles";
import { useCharge } from "../../lib/wallet";

interface ChargeDialogProps {
  amountPaise: number;
  note: string;
  onPaid: () => void;
  onClose: () => void;
}

export function ChargeDialog({ amountPaise, note, onPaid, onClose }: ChargeDialogProps) {
  const charge = useCharge();
  const [typed, setTyped] = useState("");
  // The code we last sent. The camera sees the same QR many times a second, so a repeat is
  // ignored. "Try again" sends it with the same key, which can never charge twice.
  const last = useRef<{ code: string; requestKey: string } | null>(null);

  function send(payment: { code: string; requestKey: string }) {
    last.current = payment;
    charge.mutate({ ...payment, amountPaise, note }, { onSuccess: onPaid });
  }

  function read(code: string) {
    if (charge.isPending || charge.isSuccess || last.current?.code === code) return;
    send({ code, requestKey: crypto.randomUUID() });
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (last.current?.code === typed) send(last.current);
    else read(typed);
  }

  return (
    <Dialog title={charge.isSuccess ? "Paid" : `Take ${formatRupees(amountPaise)}`} nothingToLose onClose={onClose}>
      {(close) =>
        charge.isSuccess ? (
          <>
            <PaidMessage amount={formatRupees(charge.data.amountPaise)} details={`from ${charge.data.buyer}`} after={charge.data.note ?? undefined} />
            <div className="flex justify-end">
              <button type="button" onClick={close} className={mainButton}>
                Next customer
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="mt-1 mb-4 text-sm text-ink-soft">Point the camera at the buyer's QR code.</p>
            <QrCamera onRead={read} />
            {charge.isPending && (
              <p role="status" className="mt-3 text-sm">
                Taking the payment…
              </p>
            )}
            {charge.isError && (
              <div role="alert" className="mt-3 flex items-center justify-between gap-3 rounded-lg bg-danger-tint px-3 py-2 text-sm text-danger-ink">
                {charge.error.message}
                <button type="button" onClick={() => last.current && send(last.current)} className="shrink-0 font-semibold underline">
                  Try again
                </button>
              </div>
            )}
            <form onSubmit={submit} className="mt-4 flex items-end gap-2">
              <label className="min-w-0 flex-1 text-sm font-medium">
                Or type the code under it
                <input
                  value={typed}
                  onChange={(event) => setTyped(event.target.value)}
                  autoComplete="off"
                  spellCheck={false}
                  className={`${field} uppercase`}
                />
              </label>
              <button type="submit" disabled={typed.trim() === "" || charge.isPending} className={mainButton}>
                Take
              </button>
            </form>
            <div className="mt-5 flex justify-end">
              <button type="button" onClick={close} className={plainButton}>
                Cancel
              </button>
            </div>
          </>
        )
      }
    </Dialog>
  );
}
