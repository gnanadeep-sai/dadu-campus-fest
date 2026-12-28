import { PAY_QR_PREFIX } from "@fest/shared";
import { PrintIcon } from "../../components/icons";
import { QrCode } from "../../components/QrCode";
import { mainButton, panel, plainButton } from "../../components/styles";
import { useOwnStall } from "../../lib/wallet";

// The stall's permanent code, large enough to scan from the screen. It can be printed too.
export function StallCode() {
  const { data: stall, isError, refetch } = useOwnStall();
  return (
    <div className={`${panel} shrink-0 p-4 text-center md:w-72 md:self-start`}>
      {stall ? (
        <>
          {/* "poster" is the only part of the page that is printed, see index.css */}
          <div className="poster mx-auto max-w-64">
            <p className="hidden text-2xl font-bold wrap-break-word print:block">{stall.name}</p>
            <QrCode text={PAY_QR_PREFIX + stall.code} label="Your stall's QR" />
            <p className="mt-3 text-4xl font-bold tracking-widest tabular-nums">{stall.code}</p>
            <p className="mt-1 hidden text-sm print:block">In Campus Fest, open Wallet and press Pay.</p>
          </div>
          <p className="mt-1 text-sm text-ink-soft">Buyers scan the QR or type the code.</p>
          <button type="button" onClick={() => window.print()} className={`${plainButton} mt-4 flex w-full items-center justify-center gap-2 text-sm`}>
            <PrintIcon />
            Print
          </button>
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
