import { type AddMemberResult, isBitsEmail, type Member, type Role } from "@fest/shared";
import { type FormEvent, useState } from "react";
import { Avatar } from "../../components/Avatar";
import { useAddMembers, useChangeRole, useMembers, useRemoveMember, useRoles } from "../../lib/roles";

export function MembersTab({ role }: { role: Role }) {
  const [search, setSearch] = useState("");
  const [adding, setAdding] = useState(false);
  const list = useMembers(role.id, search);
  const remove = useRemoveMember(role.id);
  const changeRole = useChangeRole();
  const roles = useRoles();

  const canAdd = role.name !== "admin";
  const canRemove = role.name !== "admin" && role.name !== "student";
  const otherRoles =
    role.name === "admin" ? [] : (roles.data ?? []).filter(({ id, name }) => id !== role.id && name !== "admin");

  return (
    <>
      <div className="flex gap-2">
        <input
          type="search"
          aria-label="Search members"
          placeholder="Search members"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          maxLength={100}
          className="w-full min-w-0 rounded-md border border-slate-300 bg-white px-3 py-2"
        />
        {canAdd && (
          <button
            type="button"
            aria-expanded={adding}
            onClick={() => setAdding(!adding)}
            className="shrink-0 rounded-md bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-700"
          >
            {adding ? "Close" : "Add Members"}
          </button>
        )}
      </div>
      {role.name === "admin" && (
        <p className="mt-3 text-sm text-slate-600">Admins are set in the server settings, not here.</p>
      )}
      {role.name === "student" && (
        <p className="mt-3 text-sm text-slate-600">Everyone who signs in with a BITS email becomes a student.</p>
      )}
      {adding && <AddMembersForm role={role} />}
      {remove.isError && (
        <p role="alert" className="mt-3 text-sm text-red-700">
          {remove.error.message}
        </p>
      )}

      {changeRole.isError && (
        <p role="alert" className="mt-3 text-sm text-red-700">
          {changeRole.error.message}
        </p>
      )}
      {changeRole.data && (
        <p role="status" className="mt-3 text-sm text-slate-600">
          {changeRole.data.email}: {changeRole.data.message}
        </p>
      )}

      {list.isPending ? (
        <p role="status" className="mt-4">
          Loading members…
        </p>
      ) : list.isError ? (
        <p role="alert" className="mt-4 text-red-700">
          {list.error.message}
        </p>
      ) : list.data.total === 0 ? (
        <p className="mt-4 text-slate-600">{search ? "Nobody matches your search." : "Nobody has this role yet."}</p>
      ) : (
        <>
          <ul className="mt-3 divide-y divide-slate-200">
            {list.data.members.map((member) => (
              <MemberRow
                key={member.id}
                member={member}
                busy={remove.isPending || changeRole.isPending}
                otherRoles={otherRoles}
                onChangeRole={(roleId) => changeRole.mutate({ email: member.email, roleId })}
                onRemove={canRemove ? () => remove.mutate(member.id) : undefined}
              />
            ))}
          </ul>
          {list.data.total > list.data.members.length && (
            <p className="mt-3 text-sm text-slate-600">
              Showing {list.data.members.length} of {list.data.total}. Search to find others.
            </p>
          )}
        </>
      )}
    </>
  );
}

interface MemberRowProps {
  member: Member;
  busy: boolean;
  otherRoles: Role[];
  onChangeRole: (roleId: string) => void;
  onRemove: (() => void) | undefined;
}

function MemberRow({ member, busy, otherRoles, onChangeRole, onRemove }: MemberRowProps) {
  const name = member.displayName ?? member.email;
  // Only BITS people can be students, so do not offer it to anyone else.
  const choices = otherRoles.filter(({ name }) => name !== "student" || isBitsEmail(member.email));
  const effect = isBitsEmail(member.email)
    ? "They will become a student."
    : "They will no longer be able to sign in.";

  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5">
      <Avatar displayName={name} pictureUrl={member.pictureUrl} />
      <div className="min-w-0 flex-1 leading-snug">
        <p className="truncate font-medium">{name}</p>
        <p className="truncate text-sm text-slate-600">
          {member.displayName ? member.email : "Has not signed in yet"}
        </p>
      </div>
      {choices.length > 0 && (
        <select
          aria-label={`Change role of ${name}`}
          value=""
          disabled={busy}
          onChange={(event) => {
            const chosen = choices.find(({ id }) => id === event.target.value);
            if (chosen && window.confirm(`Change ${name} to ${chosen.name}?`)) onChangeRole(chosen.id);
          }}
          className="order-last ml-12 min-w-0 basis-full rounded-md sm:order-none sm:ml-0 sm:shrink-0 sm:basis-32 border border-slate-300 bg-white px-2 py-1.5 text-sm hover:bg-slate-100 disabled:opacity-50"
        >
          <option value="" disabled>
            Change role
          </option>
          {choices.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      )}
      {onRemove && (
        <button
          type="button"
          aria-label={`Remove ${name}`}
          disabled={busy}
          onClick={() => {
            if (window.confirm(`Remove ${name}? ${effect}`)) onRemove();
          }}
          className="flex size-9 shrink-0 items-center justify-center rounded-full text-xl text-slate-500 hover:bg-slate-200 hover:text-slate-900 disabled:opacity-50"
        >
          ×
        </button>
      )}
    </li>
  );
}

function AddMembersForm({ role }: { role: Role }) {
  const [text, setText] = useState("");
  const add = useAddMembers(role.id);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const emails = text.split(/[\s,;]+/).filter(Boolean);
    add.mutate(emails, {
      // Leave only the emails that failed, ready to be corrected.
      onSuccess: (results) =>
        setText(
          results
            .filter((result) => result.status === "failed")
            .map((result) => result.email)
            .join(", "),
        ),
    });
  }

  return (
    <form onSubmit={handleSubmit} className="mt-3 rounded-lg border border-slate-200 bg-white p-4">
      <label htmlFor="emails" className="font-medium">
        Add people as {role.name}
      </label>
      <p id="emails-help" className="text-sm text-slate-600">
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
        className="mt-2 w-full rounded-md border border-slate-300 px-3 py-2"
      />
      <button
        type="submit"
        disabled={add.isPending}
        className="mt-2 rounded-md bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
      >
        {add.isPending ? "Adding…" : "Add"}
      </button>
      {add.isError && (
        <p role="alert" className="mt-2 text-sm text-red-700">
          {add.error.message}
        </p>
      )}
      {add.data && <AddResults results={add.data} />}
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
          <li key={result.email} className={result.status === "failed" ? "text-red-700" : "text-slate-600"}>
            {result.email}: {result.message}
          </li>
        ))}
      </ul>
    </div>
  );
}
