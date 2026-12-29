import { type ReactNode, useEffect, useState } from "react";
import { Dialog } from "./Dialog";
import { mainButton, plainButton } from "./styles";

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
  const [file, setFile] = useState<File | null>(null);
  const [problem, setProblem] = useState("");
  const isWaiting = file !== null && !upload.data;

  function clear() {
    setFile(null);
    upload.reset();
  }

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
  const dragging = useFileDrop(choose);

  return (
    <Dialog
      title={title}
      nothingToLose
      leaving={isWaiting && { title: "Cancel the upload?", details: [`${file.name} has not been uploaded yet.`], action: "Cancel upload", dismiss: "Keep the file", danger: true }}
      locked={upload.isPending}
      onClose={onClose}
    >
      {(close, cancel) => (
        <>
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

          {isWaiting && (
            <div className="mt-3 flex items-center gap-3 rounded-md border border-line px-3 py-2 text-sm">
              <span className="min-w-0 flex-1 truncate font-medium">{file.name}</span>
              <span className="shrink-0 text-ink-faint">{Math.max(1, Math.round(file.size / 1024))} KB</span>
              <button
                type="button"
                aria-label={`Do not upload ${file.name}`}
                disabled={upload.isPending}
                onClick={clear}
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
                <button type="button" onClick={clear} className={plainButton}>
                  Upload another
                </button>
                <button type="button" onClick={close} className={mainButton}>
                  Done
                </button>
              </>
            ) : (
              <>
                <button type="button" disabled={upload.isPending} onClick={cancel} className={plainButton}>
                  Cancel
                </button>
                <button type="button" disabled={!file || upload.isPending} onClick={() => file && upload.mutate(file)} className={mainButton}>
                  {upload.isPending ? "Uploading…" : "Upload"}
                </button>
              </>
            )}
          </div>
        </>
      )}
    </Dialog>
  );
}

// Takes a file dropped anywhere on the page. One that lands beside the popup would otherwise make the
// browser open it and leave the app. Says whether a file is being dragged right now.
function useFileDrop(onFiles: (files: FileList | null) => void) {
  const [dragging, setDragging] = useState(false);
  useEffect(() => {
    function over(event: DragEvent) {
      event.preventDefault();
      setDragging(true);
    }
    function leave(event: DragEvent) {
      if (event.relatedTarget === null) setDragging(false);
    }
    function drop(event: DragEvent) {
      event.preventDefault();
      setDragging(false);
      onFiles(event.dataTransfer?.files ?? null);
    }
    window.addEventListener("dragover", over);
    window.addEventListener("dragleave", leave);
    window.addEventListener("drop", drop);
    return () => {
      window.removeEventListener("dragover", over);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("drop", drop);
    };
  });
  return dragging;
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
  const counts = [...totals, { label: "Not added", status: "failed" }]
    .map(({ label, status }) => ({ label, total: results.filter((result) => result.status === status).length }))
    .filter(({ total }) => total > 0);
  return (
    <div role="status" className="mt-3">
      <p className="truncate text-sm text-ink-soft">{fileName}</p>
      <dl className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {counts.map(({ label, total }) => (
          <div key={label} className="flex flex-col-reverse justify-end rounded-md bg-subtle px-3 py-2">
            <dt className="text-xs text-ink-soft">{label}</dt>
            <dd className="text-xl font-bold">{total}</dd>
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
