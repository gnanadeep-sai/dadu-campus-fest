import { isBitsEmail, type Member, type Role } from "@fest/shared";
import { Avatar } from "../../components/Avatar";
import { useConfirm } from "../../components/ConfirmDialog";
import { ArrowIcon, DeleteIcon, LockIcon } from "../../components/icons";
import { deleteButton } from "../../components/styles";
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

const roleBox = "flex h-9 w-28 items-center gap-1.5 rounded-md px-2 text-sm sm:w-36 sm:gap-2 sm:px-3";

export function MemberRow({ member, busy, otherRoles, onChangeRole, onRemove, selection }: MemberRowProps) {
  const confirm = useConfirm();
  const name = member.displayName ?? member.email;
  const effect = isBitsEmail(member.email)
    ? "They will become a student."
    : "They will no longer be able to sign in.";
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
        selection?.selected ? "bg-indigo-50" : "hover:bg-slate-50"
      }`}
    >
      {selection && (
        <input
          type="checkbox"
          aria-label={`Select ${name}`}
          checked={selection.selected}
          disabled={selection.disabled || busy}
          onChange={selection.onToggle}
          className="size-5 shrink-0 accent-indigo-600 disabled:opacity-40"
        />
      )}
      <Avatar displayName={name} pictureUrl={member.pictureUrl} />
      <div className="min-w-0 flex-1 leading-snug">
        <p className="truncate font-medium">{name}</p>
        <p className="truncate text-sm text-slate-600">
          {member.displayName ? member.email : "Has not signed in yet"}
        </p>
      </div>
      <div className="shrink-0">
        {choices.length > 0 ? (
          <RolePicker
            label={`Change role of ${name}, now ${member.role.name}`}
            trigger={
              <>
                {role}
                <span className="ml-auto hidden text-slate-500 sm:block">
                  <ArrowIcon direction="down" />
                </span>
              </>
            }
            triggerClass={`${roleBox} border border-slate-300 bg-white hover:bg-slate-100`}
            panelClass="right-0"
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
              const question = { title: `Remove ${name}?`, details: [effect], action: "Remove", danger: true };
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
    </li>
  );
}
