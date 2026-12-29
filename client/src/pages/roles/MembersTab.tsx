import { type AddMemberResult, LIMITS, type Role } from "@fest/shared";
import { type FormEvent, useState } from "react";
import { toolbarButton, toolbarSearch } from "../../components/styles";
import { useAddMembers, useMemberAction, useMembers, useRoles } from "../../lib/roles";
import { ActionResults } from "./ActionResults";
import { BroughtBack } from "./BroughtBack";
import { MemberList } from "./MemberList";
import { MemberRow } from "./MemberRow";

export function MembersTab({ role }: { role: Role }) {
  const [filter, setFilter] = useState({ search: "", page: 1 });
  const [adding, setAdding] = useState(false);
  const list = useMembers({ ...filter, roleIds: [role.id] });
  const action = useMemberAction();
  const roles = useRoles();

  const canAdd = role.name !== "admin";
  const canRemove = role.name !== "admin";
  const otherRoles =
    role.name === "admin" ? [] : (roles.data ?? []).filter(({ id, name }) => id !== role.id && name !== "admin");

  return (
    <>
      {role.name === "admin" && (
        <p className="px-4 pt-3 text-sm text-ink-soft">Admins are set in the server settings, not here.</p>
      )}
      {role.name === "student" && (
        <p className="px-4 pt-3 text-sm text-ink-soft">Everyone who signs in with a BITS email becomes a student.</p>
      )}
      {adding && <AddMembersForm role={role} />}
      {action.isError && (
        <p role="alert" className="px-4 pt-3 text-sm text-danger-ink">
          {action.error.message}
        </p>
      )}
      {action.data && (
        <div className="px-4 pt-3">
          <ActionResults results={action.data} />
        </div>
      )}

      <MemberList
        list={list}
        emptyText={filter.search ? "Nobody matches your search." : "Nobody has this role yet."}
        onPage={(page) => setFilter({ ...filter, page })}
        toolbar={
          <>
            <input
              type="search"
              aria-label="Search members"
              placeholder="Search by name or email"
              value={filter.search}
              onChange={(event) => setFilter({ search: event.target.value, page: 1 })}
              maxLength={LIMITS.search}
              className={`${toolbarSearch} flex-1`}
            />
            {canAdd && (
              <button
                type="button"
                aria-expanded={adding}
                onClick={() => setAdding(!adding)}
                className={toolbarButton}
              >
                {adding ? "Close" : "Add people"}
              </button>
            )}
          </>
        }
      >
        {(member) => (
          <MemberRow
            key={member.id}
            member={member}
            busy={action.isPending}
            otherRoles={otherRoles}
            onChangeRole={(roleId) => action.mutate({ userIds: [member.id], roleId })}
            onRemove={canRemove ? () => action.mutate({ userIds: [member.id] }) : undefined}
          />
        )}
      </MemberList>
    </>
  );
}

// Also in the popup on the Members page, where the role is chosen first.
export function AddMembersForm({ role, onAdded }: { role: Role; onAdded?: () => void }) {
  const [text, setText] = useState("");
  const add = useAddMembers(role.id);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const emails = text.split(/[\s,;]+/).filter(Boolean);
    add.mutate(emails, {
      // Leave only the emails that failed, ready to be corrected.
      onSuccess: (results) => {
        onAdded?.();
        setText(
          results
            .filter((result) => result.status === "failed")
            .map((result) => result.email)
            .join(", "),
        );
      },
    });
  }

  return (
    <form onSubmit={handleSubmit} className="border-b border-line p-4">
      <label htmlFor="emails" className="font-medium">
        Add people as {role.name}
      </label>
      <p id="emails-help" className="text-sm text-ink-soft">
        Separate emails with commas. Each person has one role, so anyone who already has another is moved here.
      </p>
      <textarea
        id="emails"
        aria-describedby="emails-help"
        value={text}
        onChange={(event) => setText(event.target.value)}
        rows={3}
        required
        placeholder="one@example.com, two@example.com"
        className="mt-2 w-full rounded-md border border-line-strong px-3 py-2"
      />
      <button
        type="submit"
        disabled={add.isPending}
        className="mt-2 rounded-md bg-brand px-4 py-2 font-semibold text-white hover:bg-brand-hover disabled:opacity-50"
      >
        {add.isPending ? "Adding…" : "Add"}
      </button>
      {add.isError && (
        <p role="alert" className="mt-2 text-sm text-danger-ink">
          {add.error.message}
        </p>
      )}
      {add.data && (
        <>
          <AddResults results={add.data} />
          {/* The key forgets an undo that belonged to the people before */}
          <BroughtBack key={add.submittedAt} results={add.data} />
        </>
      )}
    </form>
  );
}

function AddResults({ results }: { results: AddMemberResult[] }) {
  const failed = results.filter((result) => result.status === "failed").length;
  return (
    <div role="status" className="mt-3 text-sm">
      <p className="font-medium">
        {results.length - failed} done{failed > 0 && `, ${failed} not added`}
      </p>
      <ul className="mt-1 max-h-40 overflow-y-auto">
        {results.map((result) => (
          <li key={result.email} className={result.status === "failed" ? "text-danger-ink" : "text-ink-soft"}>
            {result.email}: {result.message}
          </li>
        ))}
      </ul>
    </div>
  );
}
