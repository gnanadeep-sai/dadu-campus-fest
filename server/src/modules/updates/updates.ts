import { type Action, type CurrentUser, formatRupees, isAttendee, type Update, type Updates } from "@fest/shared";
import { and, desc, eq, inArray, isNotNull, isNull, ne, or, sql } from "drizzle-orm";
import { db } from "../../db";
import { activity, announcements, eventHelpers, passes, users } from "../../db/schema";
import { FEST_TEAM, isFor } from "../announcements/announcements";

const MOST_SHOWN = 50;

// Worth telling the person it happened to.
const personal: Action[] = [
  "passes.give", "passes.remove", "wallet.refund", "events.helper-add", "events.helper-remove", "guests.approve", "guests.reject", "guests.revoke",
  "rooms.approve", "rooms.reject", "rooms.move", "rooms.cancel", "people.role", "people.times", "people.rename",
];
// Worth telling everyone with a pass for the event, and its helpers.
const aboutEvent: Action[] = ["events.cancel", "rooms.approve", "rooms.move", "rooms.cancel"];

// Nothing is stored for this: the updates are lines of the activity log, chosen for one person. So
// cancelling an event for 2000 people writes one line, not 2000.
export async function listUpdates(user: CurrentUser): Promise<Updates> {
  const helping = db.select({ id: eventHelpers.eventId }).from(eventHelpers).where(eq(eventHelpers.userId, user.id));
  // Only what happened after they got their pass.
  const holding = sql`exists (select 1 from ${passes} where ${passes.eventId} = ${activity.eventId} and ${passes.userId} = ${user.id} and ${passes.createdAt} <= ${activity.at})`;
  const renamed = and(eq(activity.action, "events.change"), sql`${activity.changes} @> '[{"what":"Name"}]'`);
  const rows = await db
    .select({ line: activity, announcement: { title: announcements.title, text: announcements.text } })
    .from(activity)
    .leftJoin(announcements, and(eq(announcements.ringsAs, activity.id), isFor(user)))
    .where(
      and(
        eq(activity.refused, false),
        or(isNull(activity.actorId), ne(activity.actorId, user.id)), // not what they did themselves
        or(
          isNotNull(announcements.id),
          and(eq(activity.personId, user.id), inArray(activity.action, personal)),
          and(or(inArray(activity.action, aboutEvent), renamed), or(holding, inArray(activity.eventId, helping))),
        ),
      ),
    )
    .orderBy(desc(activity.id))
    .limit(MOST_SHOWN);
  const [me] = await db.select({ seen: users.updatesSeen }).from(users).where(eq(users.id, user.id));
  return { seen: me?.seen ?? 0, updates: rows.map(({ line, announcement }) => ({ id: line.id, at: line.at.toISOString(), ...(announcement ? announced(announcement, line.eventName) : inWords(line, user)) })) };
}

// Never goes back, for example when an older tab reports late.
export async function markSeen(userId: string, upTo: number): Promise<void> {
  await db
    .update(users)
    .set({ updatesSeen: sql`least(${upTo}::bigint, (select max(id) from activity))` })
    .where(and(eq(users.id, userId), sql`${users.updatesSeen} < ${upTo}`));
}

const announced = ({ title, text }: { title: string; text: string | null }, eventName: string | null) => ({
  title,
  text: [eventName ?? FEST_TEAM, text].filter(Boolean).join(": "),
  to: "/announcements",
});

type Line = typeof activity.$inferSelect;

function inWords(line: Line, { id, role, permissions }: CurrentUser): Pick<Update, "title" | "text" | "to"> {
  const { action, eventName, venueName, details, amountPaise, changes } = line;
  const event = eventName ?? "An event";
  const [change] = changes;
  const eventPage = permissions.canManageEvents ? `/event/${line.eventId}` : null;
  // Where and when it is after a move.
  const moved = changes.map(({ what, after }) => `New ${what.toLowerCase()}: ${after}`).join(" · ");
  const room = eventPage ?? (permissions.canRequestRooms ? "/bookings/mine" : null);

  // They only have a pass or help there. The details were written for the club, so they stay out.
  if (line.personId !== id) {
    const to = "/events/passes";
    if (action === "events.cancel") return { title: `${event} was cancelled`, text: "If you paid for your pass, the money is back in your wallet.", to };
    if (action === "rooms.approve") return { title: `${event} has a room`, text: [venueName, details?.split(" · ")[0]].filter(Boolean).join(", "), to };
    if (action === "rooms.move") return { title: `${event} was moved`, text: moved, to };
    if (action === "rooms.cancel") return { title: `${event} lost its room`, text: "Your pass stays valid. A new room and time will be announced.", to };
    const renamed = changes.find(({ what }) => what === "Name");
    return { title: `${renamed?.before} has a new name`, text: `It is now called ${renamed?.after}.`, to };
  }

  switch (action as Action) {
    case "passes.give":
      return { title: `You got a pass for ${event}`, text: null, to: "/events/passes" };
    case "passes.remove":
      return { title: `Your pass for ${event} was taken back`, text: null, to: "/events/passes" };
    case "wallet.refund":
      return { title: `${formatRupees(amountPaise ?? 0)} was refunded`, text: eventName ? `Pass for ${eventName}` : `${line.actorName}${details ? ` · ${details}` : ""}`, to: permissions.canUseWallet ? "/wallet" : null };
    case "events.helper-add":
      return { title: `You can now scan passes for ${event}`, text: null, to: "/events/check-in" };
    case "events.helper-remove":
      return { title: `You no longer scan passes for ${event}`, text: null, to: null };
    case "guests.approve":
      return { title: `Guest approved for ${event}`, text: details, to: eventPage };
    case "guests.reject":
      return { title: `Guest rejected for ${event}`, text: details, to: eventPage };
    case "guests.revoke":
      return { title: `A guest's QR was revoked for ${event}`, text: details, to: eventPage };
    case "rooms.approve":
      return { title: `Room approved for ${event}`, text: [venueName, details].filter(Boolean).join(" · "), to: room };
    case "rooms.reject":
      return { title: `Room request rejected for ${event}`, text: [venueName, details].filter(Boolean).join(" · "), to: room };
    case "rooms.move":
      return { title: `${event} was moved`, text: moved, to: room };
    case "rooms.cancel":
      return { title: `${event} lost its room`, text: [venueName, details].filter(Boolean).join(" · "), to: room };
    case "people.role":
      return { title: `Your role is now ${change?.after}`, text: null, to: "/" };
    case "people.times":
      return { title: "Your entry times changed", text: details, to: isAttendee(role) ? "/gate-pass" : null };
    default:
      return { title: `Your name is now ${change?.after}`, text: "An admin corrected it.", to: "/profile" };
  }
}
