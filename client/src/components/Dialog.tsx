import { type ReactNode, useEffect, useId, useRef } from "react";

interface DialogProps {
  title: string;
  wide?: boolean; // for long forms: on a computer there is room for two columns
  onClose: () => void;
  children: (close: () => void) => ReactNode;
}

// A popup for a form. The browser dims the page, keeps the keyboard inside and closes it on Escape.
export function Dialog({ title, wide, onClose, children }: DialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => dialog.current?.showModal(), []);

  // The browser reports the closing a moment late, when the page may already be opening the next
  // popup. So our own buttons tell the page at once, and the late report is ignored.
  const closed = useRef(false);
  function finish() {
    if (closed.current) return;
    closed.current = true;
    onClose();
  }
  function close() {
    dialog.current?.close();
    finish();
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      onClose={finish} // Escape
      className={`m-auto ${wide ? "max-h-[90dvh] w-[min(60rem,calc(100%-2rem))] md:max-h-[96dvh]" : "max-h-[90dvh] w-[min(32rem,calc(100%-2rem))]"} overflow-y-auto rounded-xl bg-raised p-5 text-left text-ink shadow-xl backdrop:bg-black/50`}
    >
      <h2 id={titleId} className="text-lg font-semibold wrap-break-word">
        {title}
      </h2>
      {children(close)}
    </dialog>
  );
}
