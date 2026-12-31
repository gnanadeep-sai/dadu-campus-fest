import { formatRupees, MAX_PASSES_AT_ONCE, type ScheduleItem } from "@fest/shared";
import { useState } from "react";
import { flushSync } from "react-dom";
import { Dialog } from "../../components/Dialog";
import type { TickAt } from "../../components/FromTick";
import { type HeldAt, HoldButton } from "../../components/HoldButton";
import { PaidMessage } from "../../components/PaidMessage";
import { mainButton, plainButton } from "../../components/styles";
import { useGetPasses, usePasses } from "../../lib/passes";
import { useWallet } from "../../lib/wallet";
import { BuyCouponDialog } from "../wallet/BuyCouponDialog";
import { LastPurchase } from "../wallet/LastPurchase";
import { TooLittle } from "../wallet/TooLittle";

// How many passes someone can still get for an event: the least that any of the limits allows.
export const mostPasses = ({ passesOpen, passesLeft, passesPerPerson, myPasses, visibility, isOwn }: ScheduleItem) =>
  visibility === "private" || isOwn || !passesOpen
    ? 0
    : Math.max(0, Math.min(passesLeft ?? MAX_PASSES_AT_ONCE, passesPerPerson === null ? MAX_PASSES_AT_ONCE : passesPerPerson - myPasses, MAX_PASSES_AT_ONCE));

interface GetPassesDialogProps {
  event: ScheduleItem;
  onDone: (firstPassId: string, tickAt?: TickAt) => void; // tickAt: after paying, for the pass to open out of the tick
  onClose: () => void;
}

// Asks how many passes, and takes the money for all of them together.
export function GetPassesDialog({ event, onDone, onClose }: GetPassesDialogProps) {
  const { id, name, pricePaise, peoplePerPass, passesPerPerson, myPasses, startsAt } = event;
  const [typed, setTyped] = useState("1");
  // A repeated request keeps its key, so a lost connection never makes anyone pay twice.
  const [requestKey, setRequestKey] = useState(() => crypto.randomUUID());
  const [buying, setBuying] = useState(false);
  const [heldAt, setHeldAt] = useState<HeldAt | null>(null);
  const [bought, setBought] = useState<{ first: string; count: number; paise: number } | null>(null);
  const getPasses = useGetPasses();
  usePasses(); // so that the new pass is there when the tick turns into it
  const balancePaise = useWallet(1, pricePaise > 0).data?.balancePaise;
  const most = mostPasses(event);
  const count = Number(typed);
  const valid = Number.isInteger(count) && count >= 1 && count <= most;
  const passes = count === 1 ? "a pass" : `${count} passes`;
  // While the balance is still loading, the server decides.
  const enough = !valid || balancePaise === undefined || count * pricePaise <= balancePaise;

  function choose(next: string) {
    setTyped(next);
    setRequestKey(crypto.randomUUID());
    getPasses.reset();
  }

  return (
    <>
      <Dialog title={bought ? "Paid" : `${pricePaise > 0 ? "Buy" : "Get"} passes for ${name}`} nothingToLose onClose={onClose}>
        {(close) => {
          // In one step, so that the browser never draws a moment without any popup.
          const showPass = (first: string, tickAt?: TickAt) =>
            flushSync(() => {
              close();
              onDone(first, tickAt);
            });
          function get() {
            if (!valid || getPasses.isPending) return;
            getPasses.mutate(
              { eventId: id, count, pricePaise, people: peoplePerPass, requestKey },
              {
                onSuccess: ({ id: first }) => {
                  if (pricePaise > 0) return setBought({ first, count, paise: count * pricePaise });
                  showPass(first);
                },
              },
            );
          }
          if (bought) {
            return (
              <PaidMessage
                amount={formatRupees(bought.paise)}
                details={`for ${bought.count === 1 ? "a pass" : `${bought.count} passes`} to ${name}`}
                from={heldAt}
                onShown={(at) => showPass(bought.first, at)}
              />
            );
          }
          return (
            <>
              <div className="mt-4 flex items-center justify-between gap-4">
                <label htmlFor="pass-count" className="font-medium">
                  How many?
                  {passesPerPerson !== null && <span className="block text-sm font-normal text-ink-soft">At most {passesPerPerson} per person{myPasses > 0 && `, you have ${myPasses}`}</span>}
                </label>
                <div className="flex items-center gap-2">
                  <Step label="One pass less" sign="−" disabled={count <= 1 || getPasses.isPending} onPress={() => choose(String(Math.min(count, most + 1) - 1))} />
                  <input
                    id="pass-count"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={most}
                    value={typed}
                    disabled={getPasses.isPending}
                    onChange={(changed) => choose(changed.target.value)}
                    className="h-11 w-16 [appearance:textfield] rounded-md border border-line-strong bg-surface text-center text-lg font-semibold tabular-nums [&::-webkit-inner-spin-button]:appearance-none"
                  />
                  <Step label="One pass more" sign="+" disabled={count >= most || getPasses.isPending} onPress={() => choose(String(Math.max(0, Math.floor(count)) + 1))} />
                </div>
              </div>
              <div className="mt-4 space-y-1 text-sm text-ink-soft">
                {!valid && <p className="text-danger-ink">{most > 1 ? `Choose from 1 to ${most}.` : most === 1 ? `You can get only one${myPasses > 0 ? " more" : ""}.` : "There are no more passes for you."}</p>}
                {peoplePerPass > 1 && <p>Each pass is for up to {peoplePerPass} people, who come in together.</p>}
                {valid && pricePaise > 0 && (
                  <p>
                    {count > 1 && `${count} × ${formatRupees(pricePaise)}. `}
                    {formatRupees(count * pricePaise)} will be taken from your wallet.{balancePaise !== undefined && enough && ` Current Balance: ${formatRupees(balancePaise)}`}
                  </p>
                )}
                {pricePaise > 0 && <LastPurchase from={{ event: id }} />}
                {!startsAt && <p>The room and time are not decided yet.{pricePaise > 0 && " If the event is cancelled, you get your money back."}</p>}
              </div>
              {!enough && balancePaise !== undefined && <TooLittle balancePaise={balancePaise} onBuy={() => setBuying(true)} />}
              {getPasses.isError && (
                <p role="alert" className="mt-3 text-sm text-danger-ink">
                  {getPasses.error.message}
                </p>
              )}
              <div className="mt-5 flex justify-end gap-2">
                <button type="button" onClick={close} className={plainButton}>
                  Cancel
                </button>
                {pricePaise > 0 ? (
                  <HoldButton
                    label={getPasses.isPending ? "Paying…" : valid ? `Hold to pay ${formatRupees(count * pricePaise)}` : "Hold to pay"}
                    disabled={!valid || !enough || getPasses.isPending}
                    onHeld={(at) => {
                      setHeldAt(at);
                      get();
                    }}
                  />
                ) : (
                  <button type="button" disabled={!valid || getPasses.isPending} onClick={get} className={mainButton}>
                    {valid ? `Get ${passes}` : "Get passes"}
                  </button>
                )}
              </div>
            </>
          );
        }}
      </Dialog>
      {buying && <BuyCouponDialog onClose={() => setBuying(false)} />}
    </>
  );
}

function Step({ label, sign, disabled, onPress }: { label: string; sign: string; disabled: boolean; onPress: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onPress}
      className="flex size-11 items-center justify-center rounded-md border border-line-strong text-xl font-semibold hover:bg-subtle disabled:opacity-40"
    >
      {sign}
    </button>
  );
}
