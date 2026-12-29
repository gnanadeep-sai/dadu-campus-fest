import { PASS_QR_PREFIX, spacedCode } from "@fest/shared";
import { formatDay, formatTime } from "../lib/time";
import { MenuIcon } from "./icons";
import { QrCode } from "./QrCode";

interface PassCodeProps {
  code: string;
  checkedInAt: string | null;
  people?: number;
  prefix?: string; // of another kind of QR than an event pass
  about?: string; // instead of the usual line under the QR
}

// The QR to show at the gate, for students and guests alike. Once used, it says so instead.
export function PassCode({ code, checkedInAt, people = 1, prefix = PASS_QR_PREFIX, about }: PassCodeProps) {
  if (checkedInAt) {
    return (
      <div role="status" className="py-6 text-center">
        <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-brand-tint text-brand-ink [&>svg]:size-7">
          <MenuIcon name="tick" />
        </span>
        <p className="mt-4 text-2xl font-bold">You're in</p>
        <p className="mt-1 text-sm text-ink-soft">
          Pass used {formatDay(checkedInAt)}, {formatTime(checkedInAt)}
        </p>
      </div>
    );
  }
  return (
    <div className="mx-auto max-w-64 text-center">
      <QrCode text={prefix + code} label="Your pass" />
      <p className="mt-3 font-semibold tracking-wider">{spacedCode(code)}</p>
      <p className="mt-1 text-sm text-ink-soft">{about ?? `Show this at the gate. ${people > 1 ? `It lets up to ${people} people in, all together, once.` : "It lets one person in, once."}`}</p>
    </div>
  );
}
