import { type FormEvent, type ReactNode, useRef, useState } from "react";
import { QrCamera } from "../../components/QrCamera";
import { mainButton, panel, toolbarSearch } from "../../components/styles";
import { AnswerPopup } from "./AnswerPopup";

const SAME_PASS_MS = 3_000;

interface ScannerProps {
  size?: string; // instead of the narrow box beside a list
  refusal?: string;
  waitingText: string; // before the first scan
  isPending: boolean;
  error: Error | null;
  letIn: ReactNode; // who was just let in, or null
  onCode: (code: string, onDone?: () => void) => void;
  onSeen?: () => void; // if given, each answer is a popup, and the next scan waits until it is closed
}

// The camera, the answer, and a box for typing a code. Without onSeen it scans one pass after
// another: nothing has to be pressed between two people.
export function Scanner({ size = "md:w-80 md:shrink-0 md:[&_video]:max-h-[30dvh]", refusal = "Do not let in", waitingText, isPending, error, letIn, onCode, onSeen }: ScannerProps) {
  const [typed, setTyped] = useState("");
  // The camera sees the same QR many times a second, so a pass counts again only after it has
  // been out of sight for a while.
  const last = useRef({ code: "", seen: 0 });

  const isPopupOpen = onSeen !== undefined && Boolean(letIn || error);
  const isBusy = isPending || isPopupOpen;

  function read(code: string) {
    const now = Date.now();
    const same = last.current.code === code && now - last.current.seen < SAME_PASS_MS;
    if (!same && isBusy) return; // read again as soon as the one before is done
    last.current = { code, seen: now };
    if (!same) onCode(code);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!isBusy) onCode(typed, () => setTyped(""));
  }

  const look = letIn ? "bg-good-tint text-good-ink" : error ? "bg-danger-tint text-danger-ink" : "bg-subtle text-ink-soft";
  const answer =
    letIn ||
    (error && (
      <>
        <p className={onSeen ? "text-3xl font-bold" : "text-lg font-bold"}>{refusal}</p>
        {error.message !== refusal && <p className={`wrap-break-word ${onSeen ? "mt-2 text-lg" : "text-sm"}`}>{error.message}</p>}
      </>
    ));
  const waiting = <p>{isPending ? "Checking…" : waitingText}</p>;
  return (
    <div className={`${panel} space-y-3 overflow-y-auto p-4 ${size}`}>
      <QrCamera onRead={read} />
      {/* Large and in words, not only in colour, so it can be read at a glance in a queue */}
      {onSeen ? (
        <div role="status" className="rounded-lg bg-subtle px-4 py-3 text-center text-ink-soft">
          {waiting}
        </div>
      ) : (
        <div role="status" className={`flex min-h-20 flex-col justify-center rounded-lg px-4 py-3 ${look}`}>
          {answer || waiting}
        </div>
      )}
      {isPopupOpen && (
        <AnswerPopup look={look} onClose={onSeen}>
          {answer}
        </AnswerPopup>
      )}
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
