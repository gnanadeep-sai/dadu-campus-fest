import { isBitsEmail, type Member, type Role } from "@fest/shared";
import { useState } from "react";
import { Avatar } from "../../components/Avatar";
import { useConfirm } from "../../components/ConfirmDialog";
import { ArrowIcon, DeleteIcon, EditIcon, LockIcon } from "../../components/icons";
import { deleteButton } from "../../components/styles";
import { formatEntryTimes } from "../../lib/time";
import { EntryTimesDialog } from "./EntryTimesDialog";
import { RenameDialog } from "./RenameDialog";
import { RoleDot } from "./RoleDot";
import { RolePicker } from "./RolePicker";

interface MemberRowProps {
  member: Member;
  busy: boolean;
  otherRoles: Role[];
  onChangeRole: (roleId: string) => void;
  onRemove: (() => void) | undefined;
  // Only the Members page passes these.
  selection?: { selected: boolean; disabled: boolean; onToggle: () => void };
}

// Also for several people at once, on the Members page.
export const REMOVAL_EFFECT = ["They are signed out and can no longer sign in.", "Past payments, passes and bookings keep their name.", "Adding them again brings everything back."];

const roleBox = "flex h-9 w-32 items-center gap-1.5 rounded-md px-2 text-sm sm:w-40 sm:gap-2 sm:px-3";

export function MemberRow({ member, busy, otherRoles, onChangeRole, onRemove, selection }: MemberRowProps) {
  const confirm = useConfirm();
  const [renaming, setRenaming] = useState(false);
  const [timing, setTiming] = useState(false);
  const name = member.displayName ?? member.email;
  // Only BITS people can be students, so do not offer it to anyone else.
  const choices = otherRoles.filter(({ name }) => name !== "student" || isBitsEmail(member.email));

  const role = (
    <>
      <RoleDot roleId={member.role.id} />
      <span className="truncate">{member.role.name}</span>
    </>
  );

  return (
    <li
      className={`group flex items-center gap-2 px-3 py-2.5 sm:gap-3 sm:px-4 ${
        selection?.selected ? "bg-brand-tint" : "hover:bg-subtle"
      }`}
    >
      {selection && (
        <input
          type="checkbox"
          aria-label={`Select ${name}`}
          checked={selection.selected}
          disabled={selection.disabled || busy}
          onChange={selection.onToggle}
          className="size-5 shrink-0 accent-tick disabled:opacity-40"
        />
      )}
      <Avatar displayName={name} pictureUrl={member.pictureUrl} />
      {/* On a phone the role is below the name, so that neither is cut short */}
      <div className="min-w-0 flex-1 sm:flex sm:items-center sm:gap-3">
        <div className="min-w-0 flex-1 leading-snug">
          {/* Admins change their own name. Pressing anyone else's corrects it */}
          {member.displayName && member.role.name !== "admin" ? (
            <button
              type="button"
              aria-label={`Correct the name ${name}`}
              title="Correct the name"
              disabled={busy}
              onClick={() => setRenaming(true)}
              className="flex max-w-full items-center gap-1.5 text-left font-medium enabled:hover:underline"
            >
              <span className="truncate">{name}</span>
              {/* No room for it on a phone */}
              <span className="hidden shrink-0 text-ink-faint opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 sm:block">
                <EditIcon />
              </span>
            </button>
          ) : (
            <p className="truncate font-medium">{name}</p>
          )}
          <p className="truncate text-sm text-ink-soft">
            {member.displayName ? member.email : "No display name yet"}
          </p>
          {member.entryTimes && (
            <button
              type="button"
              aria-label={`Change the check-in times of ${name}`}
              title="Change the check-in times"
              disabled={busy}
              onClick={() => setTiming(true)}
              className="block max-w-full text-left text-sm text-ink-soft enabled:hover:text-ink enabled:hover:underline"
            >
              Main gate: {formatEntryTimes(member.entryTimes)}
            </button>
          )}
        </div>
        <div className="shrink-0 max-sm:mt-1.5">
          {choices.length > 0 ? (
            <RolePicker
              label={`Change role of ${name}, now ${member.role.name}`}
              trigger={
                <>
                  {role}
                  <span className="ml-auto hidden text-ink-faint sm:block">
                    <ArrowIcon direction="down" />
                  </span>
                </>
              }
              triggerClass={`${roleBox} border border-line-strong bg-surface hover:bg-subtle`}
              panelClass="left-0 sm:right-0 sm:left-auto"
              roles={choices}
              disabled={busy}
              onChoose={(role) => onChangeRole(role.id)}
            />
          ) : (
            <span className={roleBox}>
              {role}
              <span className="ml-auto hidden sm:block">
                <LockIcon />
              </span>
            </span>
          )}
        </div>
      </div>
      {onRemove ? (
        // With a mouse, the bin appears only on the row being pointed at. Touch screens always show it,
        // except where people can be ticked on a phone: there, ticking someone offers Remove instead.
        <span
          className={`${selection ? "hidden sm:block" : ""} focus-within:opacity-100 group-hover:opacity-100 [@media(hover:hover)]:not-focus-within:not-group-hover:opacity-0`}
        >
          <button
            type="button"
            aria-label={`Remove ${name}`}
            title={`Remove ${name}`}
            disabled={busy}
            onClick={async () => {
              const question = { title: `Remove ${name}?`, details: REMOVAL_EFFECT, action: "Remove", danger: true };
              if (await confirm(question)) onRemove();
            }}
            className={deleteButton}
          >
            <DeleteIcon />
          </button>
        </span>
      ) : (
        <span className="hidden size-9 shrink-0 sm:block" />
      )}
      {timing && member.entryTimes && <EntryTimesDialog member={member} times={member.entryTimes} onClose={() => setTiming(false)} />}
      {renaming && <RenameDialog member={member} onClose={() => setRenaming(false)} />}
    </li>
  );
}
