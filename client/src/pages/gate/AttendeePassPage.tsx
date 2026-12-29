import { type AttendeePass, GATE_QR_PREFIX } from "@fest/shared";
import { Dialog } from "../../components/Dialog";
import { PassCode } from "../../components/PassCode";
import { mainButton } from "../../components/styles";
import { useAttendeePass } from "../../lib/main-gate";
import { formatDay, formatEntryTimes, formatTime } from "../../lib/time";
import { Badge } from "../bookings/Badge";

// An attendee's own QR. The same one works every time they come and go.
export function AttendeePassPage() {
  const { data: pass, isError, refetch } = useAttendeePass();
  if (!pass) {
    return isError ? (
      <div role="alert">
        <p>Could not load your gate pass.</p>
        <button type="button" onClick={() => refetch()} className={`${mainButton} mt-3`}>
          Try again
        </button>
      </div>
    ) : (
      <p role="status">Loading…</p>
    );
  }
  return (
    <article className="mx-auto max-w-md rounded-xl border border-line-strong bg-surface p-5 sm:p-8">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-bold">Gate pass</h1>
        <InsideBadge isInside={pass.isInside} />
      </div>
      <Details pass={pass} />
    </article>
  );
}

// The same, as a popup on the home page.
export function GatePassDialog({ pass, onClose }: { pass: AttendeePass; onClose: () => void }) {
  return (
    <Dialog title="Gate pass" onClose={onClose}>
      {(close) => (
        <>
          <div className="mt-2">
            <InsideBadge isInside={pass.isInside} />
          </div>
          <Details pass={pass} />
          <div className="mt-5 flex justify-end">
            <button type="button" onClick={close} className={mainButton}>
              Close
            </button>
          </div>
        </>
      )}
    </Dialog>
  );
}

export const InsideBadge = ({ isInside }: { isInside: boolean }) => (
  <span role="status">
    <Badge look={isInside ? "good" : "quiet"} label={isInside ? "Inside" : "Outside"} />
  </span>
);

function Details({ pass }: { pass: AttendeePass }) {
  const { code, isInside, latest, lastScanAt } = pass;
  const isTooLate = latest !== null && Date.parse(latest) < Date.now();
  return (
    <>
      <p className="mt-2 text-sm">
        <span className="text-ink-soft">You can enter:</span> <span className="font-medium">{formatEntryTimes(pass)}</span>
      </p>
      {isTooLate && <p className="mt-1 text-sm text-danger-ink">{isInside ? "If you leave now, you cannot come back in." : "Your time to enter is over."}</p>}
      <div className="mt-6 border-t border-line pt-6">
        <PassCode code={code} checkedInAt={null} prefix={GATE_QR_PREFIX} about={isInside ? "Leaving? Have this scanned at the exit, or you cannot enter again." : "Show this at the main gate to enter."} />
      </div>
      {lastScanAt && (
        <p className="mt-4 text-center text-xs text-ink-soft">
          Last scanned {isInside ? "in" : "out"} {formatDay(lastScanAt)}, {formatTime(lastScanAt)}
        </p>
      )}
    </>
  );
}
