import type { Announcement, CurrentUser, newAnnouncementSchema } from "@fest/shared";
import { and, desc, eq, inArray, isNull, or, sql } from "drizzle-orm";
import type { z } from "zod";
import { db } from "../../db";
import { announcements, eventHelpers, events, passes, roles, users } from "../../db/schema";
import { record } from "../activity/record";
import { isDemoAccount, isMadeUp } from "../auth/demo";
import { type Outcome, refuse } from "../bookings/bookings";
import { NO_EVENT } from "../events/events";

const MOST_SHOWN = 100;
export const FEST_TEAM = "Fest team";
const NOT_YOURS = "You do not have permission to do this";
const GONE = "This announcement no longer exists";

const ownEvents = (userId: string) => db.select({ id: events.id }).from(events).where(eq(events.organiserId, userId));

// Which announcements this person gets.
export function isFor({ id, email }: CurrentUser) {
  const passHolder = db.select({ id: passes.eventId }).from(passes).where(eq(passes.userId, id));
  const helper = db.select({ id: eventHelpers.eventId }).from(eventHelpers).where(eq(eventHelpers.userId, id));
  const myRole = sql`(select ${users.roleId} from ${users} where ${users.id} = ${id})`;
  return and(
    isNull(announcements.removedAt),
    isMadeUp(email) ? undefined : eq(announcements.madeUpOnly, false),
    or(
      and(isNull(announcements.eventId), or(sql`cardinality(${announcements.roleIds}) = 0`, sql`${myRole} = any(${announcements.roleIds})`)),
      inArray(announcements.eventId, passHolder),
      inArray(announcements.eventId, helper),
      inArray(announcements.eventId, ownEvents(id)),
    ),
  );
}

// Which ones this person looks after: a club those of its events, an admin those for the whole
// fest. The demo admin only its own kind, because anyone can open it.
function mayRemove({ id, email, permissions }: CurrentUser) {
  const ofFest = and(isNull(announcements.eventId), isDemoAccount(email) ? eq(announcements.madeUpOnly, true) : undefined);
  return or(inArray(announcements.eventId, ownEvents(id)), permissions.canManageUsers ? ofFest : sql`false`);
}

export async function listAnnouncements(user: CurrentUser, eventId: string | undefined): Promise<Announcement[]> {
  const rows = await db
    .select({ announcement: announcements, event: events.name, mine: sql<boolean>`${mayRemove(user)}` })
    .from(announcements)
    .leftJoin(events, eq(events.id, announcements.eventId))
    .where(and(isNull(announcements.removedAt), or(isFor(user), mayRemove(user)), eventId ? eq(announcements.eventId, eventId) : undefined))
    .orderBy(desc(announcements.createdAt), announcements.id)
    .limit(MOST_SHOWN);
  const names = new Map((await db.select({ id: roles.id, name: roles.name }).from(roles)).map(({ id, name }) => [id, name]));
  return rows.map(({ announcement: { id, createdAt, title, text, ringsAs, roleIds, eventId: about }, event, mine }) => ({
    id,
    at: createdAt.toISOString(),
    title,
    text,
    from: event ?? FEST_TEAM,
    audience: mine ? (about ? "People with a pass, and helpers" : audienceOf(roleIds, names)) : null,
    rings: ringsAs !== null,
  }));
}

const audienceOf = (roleIds: string[], names: Map<string, string>) =>
  roleIds.length === 0 ? "Everyone" : roleIds.map((id) => names.get(id) ?? "a deleted role").join(", ");

export async function post(user: CurrentUser, { eventId, roleIds, title, text, rings }: z.output<typeof newAnnouncementSchema>): Promise<Outcome> {
  if (!(eventId ? user.permissions.canManageEvents : user.permissions.canManageUsers)) return refuse(403, NOT_YOURS);
  return db.transaction(async (tx) => {
    if (eventId) {
      // Also for one that is cancelled or over: there may be something to explain.
      const [event] = await tx.select({ id: events.id }).from(events).where(and(eq(events.id, eventId), eq(events.organiserId, user.id)));
      if (!event) return refuse(404, NO_EVENT);
    }
    const chosen = roleIds.length > 0 ? await tx.select({ id: roles.id, name: roles.name }).from(roles).where(inArray(roles.id, roleIds)) : [];
    if (chosen.length !== new Set(roleIds).size) return refuse(404, "One of these roles no longer exists");
    const audience = eventId ? "people with a pass" : roleIds.length > 0 ? chosen.map(({ name }) => name).join(", ") : "everyone";
    const [line] = await record(tx, { action: "announcements.post", eventId, details: `${title} · To ${audience}${rings ? "" : ", without the bell"}` }, { actorId: user.id });
    const [saved] = await tx
      .insert(announcements)
      .values({ eventId, roleIds: chosen.map(({ id }) => id), title, text, ringsAs: rings ? line : null, madeUpOnly: isDemoAccount(user.email) && !eventId })
      .returning({ id: announcements.id });
    if (!saved) throw new Error("The announcement was not saved");
    return { ok: true, id: saved.id };
  });
}

// It disappears for everyone, also from the bell.
export async function remove(user: CurrentUser, id: string): Promise<Outcome> {
  return db.transaction(async (tx) => {
    const [removed] = await tx
      .update(announcements)
      .set({ removedAt: new Date() })
      .where(and(eq(announcements.id, id), isNull(announcements.removedAt), mayRemove(user)))
      .returning();
    if (!removed) return refuse(404, GONE);
    await record(tx, { action: "announcements.remove", eventId: removed.eventId, details: removed.title });
    return { ok: true, id };
  });
}
