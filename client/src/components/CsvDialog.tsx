import { type DragEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { useConfirm } from "./ConfirmDialog";
import { useOutsideClick } from "./useOutsideClick";

interface CsvResult {
  line: number;
  name: string;
  status: string; // "failed" ones are listed
  message: string;
}

interface CsvDialogProps {
  title: string;
  hint: string;
  example: string;
  totals: { label: string; status: string }[];
  upload: { data?: CsvResult[]; error: Error | null; isPending: boolean; isError: boolean; mutate: (file: File) => void; reset: () => void };
  note?: ReactNode; // shown below the totals
  onClose: () => void;
}

// A popup to drop or choose a CSV file, which then shows what happened to each line.
export function CsvDialog({ title, hint, example, totals, upload, note, onClose }: CsvDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [problem, setProblem] = useState("");
  const [dragging, setDragging] = useState(false);

  // The browser's own popup: it dims the page, keeps the keyboard inside and closes on Escape.
  useEffect(() => dialog.current?.showModal(), []);
  const confirm = useConfirm();
  const isWaiting = file !== null && !upload.data;
  async function cancel() {
    if (upload.isPending) return;
    const question = {
      title: "Cancel the upload?",
      details: [`${file?.name} has not been uploaded yet.`],
      action: "Cancel upload",
      dismiss: "Keep the file",
      danger: true,
    };
    if (!isWaiting || (await confirm(question))) dialog.current?.close();
  }
  const outsideClick = useOutsideClick(cancel);

  function choose(files: FileList | null) {
    const [first, ...others] = files ?? [];
    if (!first || upload.isPending) return;
    upload.reset(); // forget the results of an earlier file
    const isCsv = first.name.toLowerCase().endsWith(".csv");
    setFile(isCsv && others.length === 0 ? first : null);
    if (others.length > 0) setProblem("Choose one file at a time.");
    else if (!isCsv) setProblem(`${first.name} is not a CSV file. In Excel, use Save As and pick CSV.`);
    else setProblem("");
  }

  function handleDrop(event: DragEvent) {
    event.preventDefault(); // otherwise the browser opens the file and leaves our page
    setDragging(false);
    choose(event.dataTransfer.files);
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby="csv-title"
      onClose={onClose}
      {...outsideClick}
      // Stopped at the key, as in Dialog. onCancel is for the "back" gesture on a phone.
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !isWaiting) return;
        event.preventDefault();
        cancel();
      }}
      onCancel={(event) => {
        if (event.target !== event.currentTarget || !isWaiting) return; // the file box has a "cancel" of its own
        event.preventDefault();
        cancel();
      }}
      // These are on the whole popup, so a file dropped a little outside the box still counts.
      onDragOver={(event) => {
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(event) => {
        if (!(event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget))) {
          setDragging(false);
        }
      }}
      onDrop={handleDrop}
      className="m-auto max-h-[90dvh] w-[min(32rem,calc(100%-2rem))] overflow-y-auto rounded-xl bg-raised p-5 text-left text-ink shadow-xl backdrop:bg-black/50"
    >
      <div className="flex items-center justify-between">
        <h2 id="csv-title" className="text-lg font-semibold">
          {title}
        </h2>
        <button
          type="button"
          aria-label="Close"
          disabled={upload.isPending}
          onClick={cancel}
          className="flex size-9 items-center justify-center rounded-full text-xl text-ink-faint hover:bg-subtle disabled:opacity-50"
        >
          ×
        </button>
      </div>

      {upload.data ? (
        <>
          <ImportSummary fileName={file?.name ?? ""} results={upload.data} totals={totals} />
          {note}
        </>
      ) : (
        <>
          <DropZone dragging={dragging} disabled={upload.isPending} onFiles={choose} />
          <p className="mt-3 text-sm text-ink-soft">{hint}</p>
          <pre className="mt-2 overflow-x-auto rounded-md bg-subtle p-3 text-xs">{example}</pre>
        </>
      )}

      {file && !upload.data && (
        <div className="mt-3 flex items-center gap-3 rounded-md border border-line px-3 py-2 text-sm">
          <span className="min-w-0 flex-1 truncate font-medium">{file.name}</span>
          <span className="shrink-0 text-ink-faint">{Math.max(1, Math.round(file.size / 1024))} KB</span>
          <button
            type="button"
            aria-label={`Do not upload ${file.name}`}
            disabled={upload.isPending}
            onClick={() => {
              setFile(null);
              upload.reset();
            }}
            className="flex size-7 shrink-0 items-center justify-center rounded-full text-lg text-ink-faint hover:bg-subtle disabled:opacity-50"
          >
            ×
          </button>
        </div>
      )}
      {(problem || upload.isError) && (
        <p role="alert" className="mt-3 text-sm text-danger-ink">
          {problem || upload.error?.message}
        </p>
      )}

      <div className="mt-5 flex justify-end gap-2">
        {upload.data ? (
          <>
            <button
              type="button"
              onClick={() => {
                setFile(null);
                upload.reset();
              }}
              className="rounded-md border border-line-strong px-4 py-2 font-semibold hover:bg-subtle"
            >
              Upload another
            </button>
            <button
              type="button"
              onClick={() => dialog.current?.close()}
              className="rounded-md bg-brand px-4 py-2 font-semibold text-white hover:bg-brand-hover"
            >
              Done
            </button>
          </>
        ) : (
          <button
            type="button"
            disabled={!file || upload.isPending}
            onClick={() => file && upload.mutate(file)}
            className="rounded-md bg-brand px-4 py-2 font-semibold text-white hover:bg-brand-hover disabled:opacity-50"
          >
            {upload.isPending ? "Uploading…" : "Upload"}
          </button>
        )}
      </div>
    </dialog>
  );
}

interface DropZoneProps {
  dragging: boolean;
  disabled: boolean;
  onFiles: (files: FileList | null) => void;
}

function DropZone({ dragging, disabled, onFiles }: DropZoneProps) {
  return (
    <label
      className={`mt-3 flex flex-col items-center gap-1 rounded-lg border-2 border-dashed px-4 py-8 text-center transition-colors focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-brand-ink ${
        dragging ? "border-brand-ink bg-brand-tint" : "border-line-strong hover:border-brand-ink hover:bg-subtle"
      } ${disabled ? "opacity-50" : "cursor-pointer"}`}
    >
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
        className="size-10 fill-none stroke-brand-ink stroke-[1.5]"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M12 16V4m0 0L7 9m5-5 5 5M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" />
      </svg>
      <span className="font-medium">{dragging ? "Drop the file here" : "Drag a CSV file here"}</span>
      <span className="text-sm text-ink-soft">
        or <span className="font-medium text-brand-ink underline">choose a file</span>
      </span>
      <input
        type="file"
        aria-label="Choose a CSV file"
        accept=".csv,text/csv"
        disabled={disabled}
        onChange={(event) => {
          onFiles(event.target.files);
          event.target.value = ""; // so the same file can be chosen again after fixing it
        }}
        className="sr-only"
      />
    </label>
  );
}

type ImportSummaryProps = Pick<CsvDialogProps, "totals"> & { fileName: string; results: CsvResult[] };

function ImportSummary({ fileName, results, totals }: ImportSummaryProps) {
  const failed = results.filter(({ status }) => status === "failed");
  return (
    <div role="status" className="mt-3">
      <p className="truncate text-sm text-ink-soft">{fileName}</p>
      <dl className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[...totals, { label: "Not added", status: "failed" }].map(({ label, status }) => (
          <div key={label} className="flex flex-col-reverse rounded-md bg-subtle px-3 py-2">
            <dt className="text-xs text-ink-soft">{label}</dt>
            <dd className="text-xl font-bold">{results.filter((result) => result.status === status).length}</dd>
          </div>
        ))}
      </dl>
      {failed.length > 0 && (
        <>
          <p className="mt-4 text-sm font-medium">Fix these lines and upload the file again:</p>
          <ul className="mt-1 max-h-52 divide-y divide-line overflow-y-auto text-sm">
            {failed.map((result) => (
              <li key={result.line} className="py-2">
                <span className="font-medium">Line {result.line}</span>
                {result.name && <span className="wrap-anywhere"> · {result.name}</span>}
                <span className="block text-danger-ink">{result.message}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
