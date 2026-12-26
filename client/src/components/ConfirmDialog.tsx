import { createContext, type ReactNode, useCallback, useContext, useEffect, useRef, useState } from "react";

interface Question {
  title: string;
  details?: string[];
  action: string; // the word on the button, such as "Remove"
  danger?: boolean; // red button, for things that delete or remove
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
  const [asking, setAsking] = useState<{ question: Question; answer: (yes: boolean) => void } | null>(null);

  // The promise finishes when the popup is answered, which is what "await" waits for.
  const confirm = useCallback<Confirm>(
    (question) => new Promise((resolve) => setAsking({ question, answer: resolve })),
    [],
  );

  return (
    <ConfirmContext value={confirm}>
      {children}
      {asking && (
        <ConfirmDialog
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

  return (
    <dialog
      ref={dialog}
      aria-labelledby="confirm-title"
      aria-describedby={question.details ? "confirm-details" : undefined}
      // Escape and clicking outside leave this empty, so only the action button means yes.
      onClose={(event) => onAnswer(event.currentTarget.returnValue === "yes")}
      onClick={(event) => {
        if (event.target === event.currentTarget) event.currentTarget.close();
      }}
      className="m-auto w-[min(26rem,calc(100%-2rem))] rounded-xl bg-white text-left text-slate-900 shadow-xl backdrop:bg-slate-900/50"
    >
      <form method="dialog" className="p-5">
        <h2 id="confirm-title" className="text-lg font-semibold wrap-break-word">
          {question.title}
        </h2>
        {question.details && (
          <div id="confirm-details" className="mt-2 space-y-1 text-sm text-slate-600">
            {question.details.map((line) => (
              <p key={line}>{line}</p>
            ))}
          </div>
        )}
        {/* Cancel comes first so it has the focus: pressing Enter by accident does nothing */}
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="submit"
            value="no"
            className="rounded-md border border-slate-300 px-4 py-2 font-medium hover:bg-slate-100"
          >
            Cancel
          </button>
          <button
            type="submit"
            value="yes"
            className={`rounded-md px-4 py-2 font-medium text-white ${
              question.danger ? "bg-red-700 hover:bg-red-800" : "bg-indigo-600 hover:bg-indigo-700"
            }`}
          >
            {question.action}
          </button>
        </div>
      </form>
    </dialog>
  );
}
