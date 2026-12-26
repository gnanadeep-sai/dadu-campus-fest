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
        className="shrink-0 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium hover:bg-slate-100"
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
      className="m-auto max-h-[90dvh] w-[min(32rem,calc(100%-2rem))] overflow-y-auto rounded-xl bg-white p-5 text-left text-slate-900 shadow-xl backdrop:bg-slate-900/50"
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
          className="flex size-9 items-center justify-center rounded-full text-xl text-slate-500 hover:bg-slate-100 disabled:opacity-50"
        >
          ×
        </button>
      </div>

      {upload.data ? (
        <ImportSummary fileName={file?.name ?? ""} results={upload.data} />
      ) : (
        <>
          <DropZone dragging={dragging} disabled={upload.isPending} onFiles={choose} />
          <p className="mt-3 text-sm text-slate-600">
            One person per line, up to {MAX_PEOPLE}. People who already have a role get the one in the file.
          </p>
          <pre className="mt-2 overflow-x-auto rounded-md bg-slate-100 p-3 text-xs">
            {"mail,role\nstall@example.com,vendor\ndance@example.com,club"}
          </pre>
        </>
      )}

      {file && !upload.data && (
        <div className="mt-3 flex items-center gap-3 rounded-md border border-slate-200 px-3 py-2 text-sm">
          <span className="min-w-0 flex-1 truncate font-medium">{file.name}</span>
          <span className="shrink-0 text-slate-500">{Math.max(1, Math.round(file.size / 1024))} KB</span>
          <button
            type="button"
            aria-label={`Do not upload ${file.name}`}
            disabled={upload.isPending}
            onClick={() => {
              setFile(null);
              upload.reset();
            }}
            className="flex size-7 shrink-0 items-center justify-center rounded-full text-lg text-slate-500 hover:bg-slate-100 disabled:opacity-50"
          >
            ×
          </button>
        </div>
      )}
      {(problem || upload.isError) && (
        <p role="alert" className="mt-3 text-sm text-red-700">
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
              className="rounded-md border border-slate-300 px-4 py-2 font-medium hover:bg-slate-100"
            >
              Upload another
            </button>
            <button
              type="button"
              onClick={() => dialog.current?.close()}
              className="rounded-md bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-700"
            >
              Done
            </button>
          </>
        ) : (
          <button
            type="button"
            disabled={!file || upload.isPending}
            onClick={() => file && upload.mutate(file)}
            className="rounded-md bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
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
      className={`mt-3 flex flex-col items-center gap-1 rounded-lg border-2 border-dashed px-4 py-8 text-center transition-colors focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-indigo-600 ${
        dragging ? "border-indigo-600 bg-indigo-50" : "border-slate-300 hover:border-indigo-400 hover:bg-slate-50"
      } ${disabled ? "opacity-50" : "cursor-pointer"}`}
    >
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
        className="size-10 fill-none stroke-indigo-600 stroke-[1.5]"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M12 16V4m0 0L7 9m5-5 5 5M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" />
      </svg>
      <span className="font-medium">{dragging ? "Drop the file here" : "Drag a CSV file here"}</span>
      <span className="text-sm text-slate-600">
        or <span className="font-medium text-indigo-700 underline">choose a file</span>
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
      <p className="truncate text-sm text-slate-600">{fileName}</p>
      <dl className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {totals.map(([label, total]) => (
          <div key={label} className="flex flex-col-reverse rounded-md bg-slate-100 px-3 py-2">
            <dt className="text-xs text-slate-600">{label}</dt>
            <dd className="text-xl font-semibold">{total}</dd>
          </div>
        ))}
      </dl>
      {failed.length > 0 && (
        <>
          <p className="mt-4 text-sm font-medium">Fix these lines and upload the file again:</p>
          <ul className="mt-1 max-h-52 divide-y divide-slate-200 overflow-y-auto text-sm">
            {failed.map((result) => (
              <li key={result.line} className="py-2">
                <span className="font-medium">Line {result.line}</span>
                {result.email && <span className="break-all"> · {result.email}</span>}
                <span className="block text-red-700">{result.message}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
