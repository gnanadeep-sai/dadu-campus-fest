import { PAY_QR_PREFIX, type Stall } from "@fest/shared";
import { useState } from "react";
import { Dialog } from "../../components/Dialog";
import { QrCode } from "../../components/QrCode";
import { mainButton, panel, plainButton, toolbarButton } from "../../components/styles";
import { useOwnStall } from "../../lib/wallet";

// The stall's permanent code, small on the page and large in a popup to show or print.
export function StallCode() {
  const { data: stall, isError, refetch } = useOwnStall();
  const [open, setOpen] = useState(false);
  return (
    <div className={`${panel} mb-4 flex shrink-0 items-center gap-4 p-4 max-sm:flex-wrap md:flex-row`}>
      {stall ? (
        <>
          <div className="w-24 shrink-0">
            <QrCode text={PAY_QR_PREFIX + stall.code} label="Your stall's QR" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm text-ink-soft">Your stall code</p>
            <p className="text-3xl font-bold tracking-widest tabular-nums">{stall.code}</p>
            <p className="mt-1 text-sm text-ink-soft">Buyers scan the QR or type the code. It never changes.</p>
          </div>
          <button type="button" onClick={() => setOpen(true)} className={`${toolbarButton} self-start max-sm:w-full`}>
            Show large
          </button>
          {open && <Poster stall={stall} onClose={() => setOpen(false)} />}
        </>
      ) : isError ? (
        <div role="alert">
          <p>Could not load your stall code.</p>
          <button type="button" onClick={() => refetch()} className={`${mainButton} mt-3`}>
            Try again
          </button>
        </div>
      ) : (
        <p role="status">Loading…</p>
      )}
    </div>
  );
}

function Poster({ stall, onClose }: { stall: Stall; onClose: () => void }) {
  return (
    <Dialog title="For your counter" onClose={onClose}>
      {(close) => (
        <>
          {/* "poster" is the only part that is printed, see index.css */}
          <div className="poster mt-4 text-center">
            <p className="text-2xl font-bold wrap-break-word">{stall.name}</p>
            <div className="mx-auto my-3 max-w-72">
              <QrCode text={PAY_QR_PREFIX + stall.code} label="Your stall's QR" />
            </div>
            <p className="text-4xl font-bold tracking-widest tabular-nums">{stall.code}</p>
            <p className="mt-1 text-sm">In Campus Fest, open Wallet and press Pay.</p>
          </div>
          <div className="mt-5 flex justify-end gap-2">
            <button type="button" onClick={close} className={plainButton}>
              Close
            </button>
            <button type="button" onClick={() => window.print()} className={mainButton}>
              Print
            </button>
          </div>
        </>
      )}
    </Dialog>
  );
}
