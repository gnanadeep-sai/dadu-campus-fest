import { type ImportResult, MAX_PEOPLE } from "@fest/shared";
import { type ChangeEvent, useState } from "react";
import { Link } from "react-router";
import { useImportMembers } from "../../lib/roles";

export function ImportPage() {
  const [fileName, setFileName] = useState("");
  const upload = useImportMembers();

  function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = ""; // so the same file can be chosen again after fixing it
    if (!file) return;
    setFileName(file.name);
    upload.mutate(file);
  }

  return (
    <section className="max-w-2xl">
      <Link to="/roles" className="text-sm text-indigo-700">
        ← All roles
      </Link>
      <h1 className="mt-4 text-xl font-semibold">Upload people</h1>
      <p className="mt-2 text-slate-600">
        Choose a CSV file with one person per line, up to {MAX_PEOPLE}. People who already have a role get the one in the
        file.
      </p>
      <pre className="mt-3 overflow-x-auto rounded-md border border-slate-200 bg-white p-3 text-sm">
        {"mail,role\nstall@example.com,vendor\ndance@example.com,club"}
      </pre>
      <label
        className={`mt-4 inline-block rounded-md bg-indigo-600 px-4 py-2 font-medium text-white focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-indigo-600 ${
          upload.isPending ? "opacity-50" : "cursor-pointer hover:bg-indigo-700"
        }`}
      >
        {upload.isPending ? "Uploading…" : "Choose CSV file"}
        <input
          type="file"
          accept=".csv,text/csv"
          disabled={upload.isPending}
          onChange={handleFile}
          className="sr-only"
        />
      </label>
      {upload.isError && (
        <p role="alert" className="mt-4 text-red-700">
          {fileName}: {upload.error.message}
        </p>
      )}
      {upload.data && <ImportSummary fileName={fileName} results={upload.data} />}
    </section>
  );
}

function ImportSummary({ fileName, results }: { fileName: string; results: ImportResult[] }) {
  const count = (status: ImportResult["status"]) => results.filter((result) => result.status === status).length;
  const failed = results.filter((result) => result.status === "failed");

  return (
    <div role="status" className="mt-6">
      <h2 className="font-medium">{fileName}</h2>
      <p className="mt-1">
        {count("added")} added, {count("moved")} changed role, {count("unchanged")} already correct, {failed.length}{" "}
        not added
      </p>
      {failed.length > 0 && (
        <>
          <p className="mt-3 text-sm text-slate-600">Fix these lines and upload the file again:</p>
          <ul className="mt-1 divide-y divide-slate-200 text-sm">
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
