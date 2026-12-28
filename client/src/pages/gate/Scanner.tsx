import { type FormEvent, type ReactNode, useRef, useState } from "react";
import { QrCamera } from "../../components/QrCamera";
import { mainButton, panel, toolbarSearch } from "../../components/styles";

const SAME_PASS_MS = 3_000;

interface ScannerProps {
  top?: ReactNode; // above the camera
  refusal?: string;
  waitingText: string; // before the first scan
  isPending: boolean;
  error: Error | null;
  letIn: ReactNode; // who was just let in, or null
  onCode: (code: string, onDone?: () => void) => void;
}

// The camera, the answer, and a box for typing a code. It scans one pass after another: nothing
// has to be pressed between two people.
export function Scanner({ top, refusal = "Do not let in", waitingText, isPending, error, letIn, onCode }: ScannerProps) {
  const [typed, setTyped] = useState("");
  // The camera sees the same QR many times a second, so a pass counts again only after it has
  // been out of sight for a while.
  const last = useRef({ code: "", seen: 0 });

  function read(code: string) {
    const now = Date.now();
    const same = last.current.code === code && now - last.current.seen < SAME_PASS_MS;
    if (!same && isPending) return; // read again as soon as the one before is done
    last.current = { code, seen: now };
    if (!same) onCode(code);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!isPending) onCode(typed, () => setTyped(""));
  }

  const look = letIn ? "bg-brand-tint text-brand-ink" : error ? "bg-danger-tint text-danger-ink" : "bg-subtle text-ink-soft";
  return (
    <div className={`${panel} space-y-3 overflow-y-auto p-4 md:w-80 md:shrink-0`}>
      {top}
      {/* Lower on a laptop, so the box for typing fits below it */}
      <div className="md:[&_video]:max-h-[30dvh]">
        <QrCamera onRead={read} />
      </div>
      {/* Large and in words, not only in colour, so it can be read at a glance in a queue */}
      <div role="status" className={`flex min-h-20 flex-col justify-center rounded-lg px-4 py-3 ${look}`}>
        {letIn ??
          (error ? (
            <>
              <p className="text-lg font-bold">{refusal}</p>
              <p className="text-sm wrap-break-word">{error.message}</p>
            </>
          ) : (
            <p>{isPending ? "Checking…" : waitingText}</p>
          ))}
      </div>
      <form onSubmit={submit} className="text-sm">
        <label htmlFor="pass-code" className="font-medium">
          Or type the code
        </label>
        <div className="mt-1 flex gap-2">
          <input
            id="pass-code"
            value={typed}
            maxLength={40}
            onChange={(event) => setTyped(event.target.value)}
            autoComplete="off"
            spellCheck={false}
            className={`${toolbarSearch} uppercase`}
          />
          <button type="submit" disabled={typed.trim() === "" || isPending} className={`${mainButton} h-10`}>
            Check
          </button>
        </div>
      </form>
    </div>
  );
}
