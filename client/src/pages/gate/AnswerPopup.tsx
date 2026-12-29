import { type ReactNode, useEffect, useRef } from "react";
import { useOutsideClick } from "../../components/useOutsideClick";

// The answer to a scan, in large words. Scanning goes on once it is closed.
export function AnswerPopup({ look, onClose, children }: { look: string; onClose: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const ok = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
    ok.current?.focus(); // so that Enter closes it, even when a phone number to call comes first
  }, []);
  const close = () => dialog.current?.close();
  const outsideClick = useOutsideClick(close);
  return (
    <dialog
      ref={dialog}
      aria-label="Answer"
      aria-describedby="scan-answer"
      onClose={onClose} // however it was closed: the button, a click outside or Escape
      {...outsideClick}
      className="m-auto w-[min(26rem,calc(100%-2rem))] rounded-xl bg-raised p-5 text-center shadow-xl backdrop:bg-black/50"
    >
      <div id="scan-answer" className={`flex min-h-40 flex-col justify-center rounded-lg px-4 py-6 ${look}`}>
        {children}
      </div>
      <button ref={ok} type="button" onClick={close} className="mt-4 h-14 w-full rounded-lg bg-brand text-lg font-semibold text-white hover:bg-brand-hover">
        OK
      </button>
    </dialog>
  );
}
