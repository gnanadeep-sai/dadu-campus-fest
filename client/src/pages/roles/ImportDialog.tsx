import { type ImportResult, MAX_PEOPLE } from "@fest/shared";
import { type DragEvent, useEffect, useRef, useState } from "react";
import { useImportMembers } from "../../lib/roles";

// The button and the popup it opens. Used on the Roles and Members pages.
export function ImportButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="shrink-0 rounded-md border border-line-strong bg-surface px-3 py-2 text-sm font-medium hover:bg-subtle"
      >
        Upload people (CSV)
      </button>
      {open && <ImportDialog onClose={() => setOpen(false)} />}
    </>
  );
}

function ImportDialog({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [problem, setProblem] = useState("");
  const [dragging, setDragging] = useState(false);
  const upload = useImportMembers();

  // The browser's own popup: it dims the page, keeps the keyboard inside and closes on Escape.
  useEffect(() => dialog.current?.showModal(), []);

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
      aria-labelledby="import-title"
      onClose={onClose}
      onCancel={(event) => {
        if (upload.isPending) event.preventDefault();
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
        <h2 id="import-title" className="text-lg font-semibold">
          Upload people
        </h2>
        <button
          type="button"
          aria-label="Close"
          disabled={upload.isPending}
          onClick={() => dialog.current?.close()}
          className="flex size-9 items-center justify-center rounded-full text-xl text-ink-faint hover:bg-subtle disabled:opacity-50"
        >
          ×
        </button>
      </div>

      {upload.data ? (
        <ImportSummary fileName={file?.name ?? ""} results={upload.data} />
      ) : (
        <>
          <DropZone dragging={dragging} disabled={upload.isPending} onFiles={choose} />
          <p className="mt-3 text-sm text-ink-soft">
            One person per line, up to {MAX_PEOPLE}. People who already have a role get the one in the file.
          </p>
          <pre className="mt-2 overflow-x-auto rounded-md bg-subtle p-3 text-xs">
            {"mail,role\nstall@example.com,vendor\ndance@example.com,club"}
          </pre>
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

function ImportSummary({ fileName, results }: { fileName: string; results: ImportResult[] }) {
  const count = (status: ImportResult["status"]) => results.filter((result) => result.status === status).length;
  const failed = results.filter((result) => result.status === "failed");
  const totals: [string, number][] = [
    ["Added", count("added")],
    ["Changed role", count("moved")],
    ["Already correct", count("unchanged")],
    ["Not added", failed.length],
  ];

  return (
    <div role="status" className="mt-3">
      <p className="truncate text-sm text-ink-soft">{fileName}</p>
      <dl className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {totals.map(([label, total]) => (
          <div key={label} className="flex flex-col-reverse rounded-md bg-subtle px-3 py-2">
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
                {result.email && <span className="break-all"> · {result.email}</span>}
                <span className="block text-danger-ink">{result.message}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
