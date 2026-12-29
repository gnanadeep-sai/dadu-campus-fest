import { isLocked, type Permission, permissionSchema, type Role } from "@fest/shared";
import { useChangePermission } from "../../lib/roles";

const details: Record<Permission, { label: string; description: string }> = {
  canGetPasses: { label: "Get event passes", description: "Get a digital pass for an event." },
  canUseWallet: { label: "Use wallet", description: "Buy coupons and pay with the balance." },
  canRequestRooms: { label: "Request rooms", description: "Ask to book a room or auditorium." },
  canManageEvents: {
    label: "Manage own events",
    description: "Create events, ask for guests and let people in.",
  },
  canRedeemCoupons: { label: "Redeem coupons", description: "Take payments from wallets at a stall, and refund them." },
  canApproveBookings: {
    label: "Approve bookings",
    description: "Approve or reject room requests made by other people.",
  },
  canCheckInGuests: { label: "Scan at the main gate", description: "Let attendees in and out, and let in guests from outside." },
  canSeeGateHistory: { label: "See the main gate history", description: "Who went in and out, when, and who scanned them." },
  canViewDashboard: { label: "View dashboard", description: "See bookings, sales and footfall for the whole fest." },
  canManageUsers: { label: "Manage users and roles", description: "Use this page." },
};

export function PermissionsTab({ role }: { role: Role }) {
  const change = useChangePermission(role.id);

  return (
    <div className="px-4 pt-3">
      <p className="text-sm text-ink-soft">
        {role.name === "admin"
          ? "Admins always have every permission."
          : "Changes apply immediately, even to people who are already signed in."}
      </p>
      {change.isError && (
        <p role="alert" className="mt-2 text-sm text-danger-ink">
          {change.error.message}
        </p>
      )}
      <ul className="divide-y divide-line">
        {permissionSchema.options.map((permission) => (
          <li key={permission}>
            <PermissionSwitch
              {...details[permission]}
              on={role.permissions[permission]}
              locked={isLocked(role.name, permission)}
              busy={change.isPending}
              onChange={(allowed) => change.mutate({ permission, allowed })}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}

interface PermissionSwitchProps {
  label: string;
  description: string;
  on: boolean;
  locked: boolean;
  busy: boolean;
  onChange: (on: boolean) => void;
}

function PermissionSwitch({ label, description, on, locked, busy, onChange }: PermissionSwitchProps) {
  return (
    <label className={`flex items-center justify-between gap-6 py-4 ${locked ? "" : "cursor-pointer"}`}>
      <span>
        <span className={`block font-medium ${locked ? "text-ink-faint" : ""}`}>{label}</span>
        <span className="block text-sm text-ink-soft">
          {description}
          {locked && !on && " Not available for this role."}
        </span>
      </span>
      <input
        type="checkbox"
        role="switch"
        checked={on}
        disabled={locked || busy}
        onChange={(event) => onChange(event.target.checked)}
        className="peer sr-only"
      />
      <span
        aria-hidden="true"
        className={`relative h-6 w-11 shrink-0 rounded-full bg-track transition-colors after:absolute after:top-0.5 after:left-0.5 after:size-5 after:rounded-full after:bg-white after:transition-transform peer-checked:bg-brand peer-checked:after:translate-x-5 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand-ink ${locked ? "opacity-40" : ""}`}
      />
    </label>
  );
}
