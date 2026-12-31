import { type KeyboardEvent, type ReactNode, useEffect, useId, useLayoutEffect, useRef } from "react";
import { type Question, useConfirm } from "./ConfirmDialog";
import { posterName } from "./Poster";
import { useOutsideClick } from "./useOutsideClick";

interface DialogProps {
  title: string;
  above?: ReactNode; // a picture over the title, which is then centred
  poster?: ReactNode; // shows the title very large on a coloured top, with this below it
  wide?: boolean; // for long forms: on a computer there is room for two columns
  around?: ReactNode; // see SideArrows. On a phone the popup leaves room for them below it
  nothingToLose?: boolean; // close without asking, because it is saved or was only a word to type again
  leaving?: Question | false; // asked before closing, whatever was typed
  locked?: boolean; // cannot be closed right now
  onClose: () => void;
  // "close" just closes, for example after saving. "cancel" asks first if something was typed.
  children: (close: () => void, cancel: () => void) => ReactNode;
}

// A popup for a form. The browser dims the page, keeps the keyboard inside and closes it on Escape.
// Clicking outside closes it too. Once something was typed or chosen, all of these ask first.
export function Dialog({ title, above, poster, wide, around, nothingToLose, leaving, locked, onClose, children }: DialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  // Before the browser draws, so that one popup can follow another without a flicker.
  useLayoutEffect(() => {
    dialog.current?.showModal();
  }, []);
  const hasLayers = Boolean(around);
  useEffect(() => {
    // Opened after the popup, so that they lie above it.
    for (const layer of dialog.current?.querySelectorAll<HTMLElement>("[popover]:not(:popover-open)") ?? []) layer.showPopover();
  }, [hasLayers]);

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
  const changed = useRef(false);
  const confirm = useConfirm();
  const mustAsk = () => locked || !!leaving || (changed.current && !nothingToLose);
  async function cancel() {
    if (locked) return;
    const question = leaving || { title: "Discard your changes?", action: "Discard", dismiss: "Keep editing", danger: true };
    if (!mustAsk() || (await confirm(question))) close();
  }
  const outsideClick = useOutsideClick(cancel);

  // Stopped at the key, because the browser lets a page refuse the closing itself only sometimes.
  function handleKey(event: KeyboardEvent) {
    if (event.key !== "Escape" || !mustAsk()) return;
    event.preventDefault();
    cancel();
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      onClose={finish} // Escape
      onKeyDown={handleKey}
      // The "back" gesture on a phone, and Escape while nothing in the popup has the focus.
      onCancel={(event) => {
        if (event.target !== event.currentTarget || !mustAsk()) return;
        event.preventDefault();
        cancel();
      }}
      onInput={() => {
        changed.current = true;
      }}
      {...outsideClick}
      className={`m-auto ${wide ? "max-h-[90dvh] w-[min(60rem,calc(100%-2rem))] md:max-h-[96dvh]" : `${around ? "max-h-[calc(100dvh-11rem)] sm:max-h-[90dvh] md:max-h-[96dvh]" : "max-h-[90dvh] md:max-h-[96dvh]"} w-[min(32rem,calc(100%-2rem))]`} overflow-y-auto rounded-xl bg-raised p-5 text-left text-ink shadow-xl backdrop:bg-black/50`}
    >
      {poster ? (
        <div className="-mx-5 -mt-5 mb-5 bg-brand p-5 pt-6 text-white">
          <h2 id={titleId} className={posterName(title)}>
            {title}
          </h2>
          {poster}
        </div>
      ) : (
        <>
          {above}
          <h2 id={titleId} className={`text-lg font-semibold wrap-break-word ${above ? "mt-2 text-center" : ""}`}>
            {title}
          </h2>
        </>
      )}
      {children(close, cancel)}
      {around}
    </dialog>
  );
}
