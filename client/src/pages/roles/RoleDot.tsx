import { useRoles } from "../../lib/roles";

const colours = ["bg-rose-500", "bg-amber-500", "bg-emerald-500", "bg-sky-500", "bg-violet-500", "bg-pink-500"];

// A role has the same colour everywhere. It comes from the role's place in the list.
export function RoleDot({ roleId }: { roleId: string }) {
  const place = (useRoles().data ?? []).findIndex(({ id }) => id === roleId);
  return (
    <span
      aria-hidden="true"
      className={`size-2.5 shrink-0 rounded-full ${colours[place % colours.length] ?? "bg-slate-300"}`}
    />
  );
}
