import { type AddMemberResult, isBitsEmail, MAX_PEOPLE, type Member, type Role } from "@fest/shared";
import { useState } from "react";
import { useConfirm } from "../../components/ConfirmDialog";
import { fittedPage, pageTitle, panel, toolbarButton, toolbarSearch } from "../../components/styles";
import { type MemberAction, useAllMembers, useMemberAction, useRoles } from "../../lib/roles";
import { ImportButton } from "../roles/ImportDialog";
import { MemberList } from "../roles/MemberList";
import { MemberRow } from "../roles/MemberRow";
import { RolePicker } from "../roles/RolePicker";
import { RoleFilter } from "./RoleFilter";

const isAdmin = (member: Member) => member.role.name === "admin";

export function MembersPage() {
  const [filter, setFilter] = useState({ search: "", roleIds: [] as string[], page: 1 });
  // The whole person is kept, not only the id, so a selection survives changing page or filter.
  const [selected, setSelected] = useState<Member[]>([]);
  const list = useAllMembers(filter);
  const roles = useRoles();
  const action = useMemberAction();

  const allRoles = roles.data ?? [];
  const rolesToGive = allRoles.filter(({ name }) => name !== "admin");
  const isSelected = (member: Member) => selected.some(({ id }) => id === member.id);

  const selectable = (list.data?.members ?? []).filter((member) => !isAdmin(member));
  const pageSelected = selectable.length > 0 && selectable.every(isSelected);

  function toggle(member: Member) {
    setSelected(isSelected(member) ? selected.filter(({ id }) => id !== member.id) : [...selected, member]);
  }

  function togglePage() {
    // Deselecting clears people ticked on other pages too, so nobody stays selected unseen.
    setSelected(pageSelected ? [] : [...selected, ...selectable.filter((member) => !isSelected(member))]);
  }

  function run(change: MemberAction) {
    // These people have changed, so they should not stay selected.
    action.mutate(change, {
      onSuccess: () => setSelected((now) => now.filter(({ id }) => !change.userIds.includes(id))),
    });
  }

  return (
    <section data-own-scroll className={fittedPage}>
      <div className={pageTitle}>
        <h1 className="text-xl font-semibold">Members</h1>
        <ImportButton />
      </div>
      {action.isError && (
        <p role="alert" className="mb-3 text-sm text-danger-ink">
          {action.error.message}
        </p>
      )}
      {action.data && <ActionResults results={action.data} />}

      <div className={`${panel} md:flex md:flex-1`}>
        <MemberList
          list={list}
          acting={selected.length > 0}
          emptyText="Nobody matches."
          onPage={(page) => setFilter({ ...filter, page })}
          toolbar={
            <>
              <input
                type="checkbox"
                aria-label={pageSelected ? "Deselect all" : "Select all"}
                title={pageSelected ? "Deselect all" : "Select all"}
                checked={pageSelected}
                // The dash shown when only some are ticked can be set only from code, not in HTML.
                ref={(box) => {
                  if (box) box.indeterminate = selected.length > 0 && !pageSelected;
                }}
                disabled={selectable.length === 0 || action.isPending}
                onChange={togglePage}
                className="size-5 shrink-0 accent-tick disabled:opacity-40"
              />
              {/* The toolbar shows what can be done now: find people, or act on the ticked ones */}
              {selected.length > 0 ? (
                <SelectionActions selected={selected} busy={action.isPending} roles={rolesToGive} onRun={run} />
              ) : (
                <div className="flex min-w-0 flex-1 gap-2">
                  <input
                    type="search"
                    aria-label="Search by name or email"
                    placeholder="Search by name or email"
                    value={filter.search}
                    onChange={(event) => setFilter({ ...filter, search: event.target.value, page: 1 })}
                    maxLength={100}
                    className={toolbarSearch}
                  />
                  <RoleFilter
                    roles={allRoles}
                    chosen={filter.roleIds}
                    onChange={(roleIds) => setFilter({ ...filter, roleIds, page: 1 })}
                  />
                </div>
              )}
            </>
          }
        >
          {(member) => (
            <MemberRow
              key={member.id}
              member={member}
              busy={action.isPending}
              otherRoles={isAdmin(member) ? [] : rolesToGive.filter(({ id }) => id !== member.role.id)}
              onChangeRole={(roleId) => run({ userIds: [member.id], roleId })}
              onRemove={
                isAdmin(member) || member.role.name === "student" ? undefined : () => run({ userIds: [member.id] })
              }
              selection={{
                selected: isSelected(member),
                disabled: isAdmin(member),
                onToggle: () => toggle(member),
              }}
            />
          )}
        </MemberList>
      </div>
    </section>
  );
}

interface SelectionActionsProps {
  selected: Member[];
  busy: boolean;
  roles: Role[];
  onRun: (action: MemberAction) => void;
}

function SelectionActions({ selected, busy, roles, onRun }: SelectionActionsProps) {
  const confirm = useConfirm();
  const userIds = selected.map(({ id }) => id);
  const people = selected.length === 1 ? "1 person" : `${selected.length} people`;
  const removable = selected.filter(({ role }) => role.name !== "student");

  if (selected.length > MAX_PEOPLE) {
    return <p className="text-sm text-danger-ink">Select at most {MAX_PEOPLE} people at a time.</p>;
  }
  return (
    <div className="flex min-w-0 flex-1 items-center gap-2">
      <span role="status" className="mr-auto font-medium whitespace-nowrap">
        {selected.length} selected
      </span>
      <RolePicker
        label={`Change role of ${people}`}
        trigger="Change role"
        triggerClass={toolbarButton}
        panelClass="right-0"
        roles={roles}
        disabled={busy}
        onChoose={async (role) => {
          if (await confirm({ title: `Change ${people} to ${role.name}?`, action: "Change role" })) onRun({ userIds, roleId: role.id });
        }}
      />
      <button
        type="button"
        aria-label={`Remove ${people}`}
        title={removable.length === 0 ? "Students can only be given another role" : `Remove ${people}`}
        disabled={busy || removable.length === 0}
        onClick={async () => {
          const question = {
            title: `Remove ${people}?`,
            details: removalSummary(selected),
            action: "Remove",
            danger: true,
          };
          if (await confirm(question)) onRun({ userIds });
        }}
        className={`${toolbarButton} text-danger-ink`}
      >
        Remove
      </button>
    </div>
  );
}

// Shown before removing several people, so it is clear what happens to each of them.
function removalSummary(members: Member[]) {
  const students = members.filter(({ role }) => role.name === "student").length;
  const toStudent = members.filter(({ role, email }) => role.name !== "student" && isBitsEmail(email)).length;
  const lines: [string, number][] = [
    ["Become students (BITS email)", toStudent],
    ["Can no longer sign in", members.length - students - toStudent],
    ["Not changed (already students)", students],
  ];
  return lines.filter(([, count]) => count > 0).map(([label, count]) => `${label}: ${count}`);
}

function ActionResults({ results }: { results: AddMemberResult[] }) {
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
