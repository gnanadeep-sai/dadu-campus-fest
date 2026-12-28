import type { Guest } from "@fest/shared";
import type { guests } from "../../db/schema";

// A guest as their club sees them. The code of the QR is left out: it is for the guest.
export const showGuest = ({ id, name, reason, workLink, requirements, email, status, rejectionReason, emailedAt, arrivedAt }: typeof guests.$inferSelect): Guest => ({
  id,
  name,
  reason,
  workLink,
  requirements,
  email,
  status,
  rejectionReason,
  emailed: emailedAt !== null,
  arrivedAt: arrivedAt?.toISOString() ?? null,
});
