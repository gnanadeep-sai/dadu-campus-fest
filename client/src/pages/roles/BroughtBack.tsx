import type { AddMemberResult } from "@fest/shared";
import { useState } from "react";
import { toolbarButton } from "../../components/styles";
import { useMemberAction } from "../../lib/roles";

const NAMED = 3; // up to this many are named straight away

// After adding people: who had been removed before. With an old file this may be a mistake, so it
// can be undone for all of them at once, without touching anyone else in the file.
export function BroughtBack({ results }: { results: AddMemberResult[] }) {
  const [open, setOpen] = useState(false);
  const undo = useMemberAction();
  const people = results.flatMap(({ email, person }) => (person ? [{ ...person, email }] : []));
  if (people.length === 0) return null;
  const count = people.length === 1 ? "1 removed person was" : `${people.length} removed people were`;
  const removed = undo.data?.filter(({ status }) => status === "removed").length;
  return (
    <div role="status" className="mt-4 rounded-md bg-brand-tint p-3 text-sm">
      <p className="font-medium text-brand-ink">
        {removed === undefined ? `${count} brought back` : `${removed} of ${people.length} removed again`}
      </p>
      {(open || people.length <= NAMED) && (
        <ul className="mt-1 max-h-48 overflow-y-auto">
          {people.map(({ id, name, email }) => (
            <li key={id} className="py-0.5 wrap-anywhere">
              {name}
              {name !== email && <span className="text-ink-soft"> · {email}</span>}
            </li>
          ))}
        </ul>
      )}
      {undo.isError && (
        <p role="alert" className="mt-1 text-danger-ink">
          {undo.error.message}
        </p>
      )}
      <div className="mt-2 flex flex-wrap gap-2 empty:hidden">
        {people.length > NAMED && (
          <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className={toolbarButton}>
            {open ? "Hide" : "Show who"}
          </button>
        )}
        {!undo.data && (
          <button type="button" disabled={undo.isPending} onClick={() => undo.mutate({ userIds: people.map(({ id }) => id) })} className={toolbarButton}>
            {undo.isPending ? "Removing…" : people.length === 1 ? "Remove again" : "Remove them again"}
          </button>
        )}
      </div>
    </div>
  );
}
