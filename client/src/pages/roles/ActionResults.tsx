import type { AddMemberResult } from "@fest/shared";

// What happened after people were moved or removed.
export function ActionResults({ results }: { results: AddMemberResult[] }) {
  const failed = results.filter(({ status }) => status === "failed");
  const [only] = results;
  return (
    <div role="status" className="mb-3 shrink-0 text-sm">
      <p className="text-ink-soft">
        {results.length === 1 && only
          ? `${only.email}: ${only.message}`
          : `${results.length - failed.length} done${failed.length > 0 ? `, ${failed.length} not changed` : ""}`}
      </p>
      {results.length > 1 && failed.length > 0 && (
        <ul className="mt-1 max-h-40 overflow-y-auto text-danger-ink">
          {failed.map(({ email, message }) => (
            <li key={email}>
              {email}: {message}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
