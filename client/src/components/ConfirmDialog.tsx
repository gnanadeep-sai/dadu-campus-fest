import { createContext, type ReactNode, useCallback, useContext, useEffect, useRef, useState } from "react";
import { HoldButton } from "./HoldButton";
import { useOutsideClick } from "./useOutsideClick";

interface Question {
  title: string;
  details?: string[];
  action: string; // the word on the button, such as "Remove"
  dismiss?: string; // the word on the other button, if "Cancel" would be unclear
  danger?: boolean; // red button, for things that delete or remove
  hold?: boolean; // the button has to be held down for a second, for payments and things that cannot be undone
}

type Confirm = (question: Question) => Promise<boolean>;

const ConfirmContext = createContext<Confirm | null>(null);

// Use it like: if (await confirm({ title: "Delete it?", action: "Delete" })) ...
export function useConfirm() {
  const confirm = useContext(ConfirmContext);
  if (!confirm) throw new Error("useConfirm needs a ConfirmProvider above it");
  return confirm;
}

// Wraps the whole app, so any page can ask a question and wait for the answer.
export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [asking, setAsking] = useState<{ id: string; question: Question; answer: (yes: boolean) => void } | null>(null);

  // The promise finishes when the popup is answered, which is what "await" waits for.
  const confirm = useCallback<Confirm>(
    (question) => new Promise((resolve) => setAsking({ id: crypto.randomUUID(), question, answer: resolve })),
    [],
  );

  return (
    <ConfirmContext value={confirm}>
      {children}
      {asking && (
        <ConfirmDialog
          key={asking.id}
          question={asking.question}
          onAnswer={(yes) => {
            setAsking(null);
            asking.answer(yes);
          }}
        />
      )}
    </ConfirmContext>
  );
}

function ConfirmDialog({ question, onAnswer }: { question: Question; onAnswer: (yes: boolean) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);

  // The browser's own popup: it dims the page, keeps the keyboard inside and closes on Escape.
  useEffect(() => dialog.current?.showModal(), []);
  // The browser reports the closing a moment late, so our buttons answer at once and only once.
  // Otherwise a late report could answer the next question.
  const answered = useRef(false);
  function answer(yes: boolean) {
    if (answered.current) return;
    answered.current = true;
    dialog.current?.close();
    onAnswer(yes);
  }
  const outsideClick = useOutsideClick(() => answer(false));

  return (
    <dialog
      ref={dialog}
      aria-labelledby="confirm-title"
      aria-describedby={question.details ? "confirm-details" : undefined}
      onClose={() => answer(false)} // Escape
      {...outsideClick}
      className="m-auto w-[min(26rem,calc(100%-2rem))] rounded-xl bg-raised p-5 text-left text-ink shadow-xl backdrop:bg-black/50"
    >
      <h2 id="confirm-title" className="text-lg font-semibold wrap-break-word">
        {question.title}
      </h2>
      {question.details && (
        <div id="confirm-details" className="mt-2 space-y-1 text-sm text-ink-soft">
          {question.details.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </div>
      )}
      {/* Cancel comes first so it has the focus: pressing Enter by accident does nothing */}
      <div className="mt-5 flex justify-end gap-2">
        <button
          type="button"
          onClick={() => answer(false)}
          className="rounded-md border border-line-strong px-4 py-2 font-semibold hover:bg-subtle"
        >
          {question.dismiss ?? "Cancel"}
        </button>
        {question.hold ? (
          <HoldButton label={question.action} danger={question.danger} onHeld={() => answer(true)} />
        ) : (
          <button
            type="button"
            onClick={() => answer(true)}
            className={`rounded-md px-4 py-2 font-semibold text-white ${
              question.danger ? "bg-danger hover:bg-danger-hover" : "bg-brand hover:bg-brand-hover"
            }`}
          >
            {question.action}
          </button>
        )}
      </div>
    </dialog>
  );
}
