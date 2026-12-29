import { AsyncLocalStorage } from "node:async_hooks";
import type { Action, ActivityChange } from "@fest/shared";
import { type SQL, sql } from "drizzle-orm";
import { db, type Transaction } from "../../db";
import { activity } from "../../db/schema";

export interface Entry {
  action: Action;
  personId?: string | null | undefined; // whom it happened to
  eventId?: string | null | undefined;
  venueId?: string | null | undefined;
  amountPaise?: number | undefined;
  details?: string | null | undefined;
  changes?: ActivityChange[] | undefined;
}

// What belongs to the request that is being answered right now. Like Python's contextvars: every
// request has its own, so functions deep inside can see who is asking without being told.
interface Asking {
  userId: string | undefined;
  about: Partial<Entry>;
}
const asking = new AsyncLocalStorage<Asking>();
export const during = (userId: string | undefined, work: () => void) => asking.run({ userId, about: {} }, work);

// Known before it is clear whether it will work out. If it is refused, the log can still say whose
// pass it was, for example.
export function thisIsAbout(about: Partial<Entry>) {
  const now = asking.getStore();
  if (now) Object.assign(now.about, about);
}
export const whatItWasAbout = () => asking.getStore()?.about ?? {};

const idIn = (table: "users" | "events" | "venues", id: string | null | undefined) => (id ? sql`(select id from ${sql.raw(table)} where id = ${id})` : null);
const nameIn = (table: "events" | "venues", id: string | null | undefined) => (id ? sql`(select name from ${sql.raw(table)} where id = ${id})` : null);
const personIn = (id: string | null | undefined) => (id ? sql`(select coalesce(display_name, email) from users where id = ${id})` : null);

// True when nobody real is in the line. The club of the event counts too: its guests are real people.
const onlyMadeUp = (ids: string[], eventId: string | null | undefined): SQL => sql`not exists (
  select 1 from users
  where email not ilike '%@example.com'
    and (id in (${sql.join(ids.map((id) => sql`${id}`), sql`, `)}) or id = (select organiser_id from events where events.id = ${eventId ?? null}))
)`;

interface Options {
  actorId?: string | undefined; // for signing in, when the request does not belong to anyone yet
  refused?: boolean;
}

// Writes lines in the log. Always give it the transaction of the action itself, so that both are
// saved or neither is. Names are looked up and copied, so call it before deleting something.
// Outside a request nothing is written: the seed fills the log in its own way.
// Returns the numbers of the new lines.
export async function record(tx: Transaction | typeof db, entries: Entry | Entry[], { actorId = asking.getStore()?.userId, refused = false }: Options = {}): Promise<number[]> {
  const list = [entries].flat();
  if (!actorId || list.length === 0) return [];
  const saved = await tx.insert(activity).values(
    list.map(({ action, personId, eventId, venueId, amountPaise, details, changes }) => {
      const other = personId === actorId ? null : personId;
      return {
        action,
        refused,
        actorId,
        actorName: personIn(actorId),
        actorRole: sql`(select roles.name from users join roles on roles.id = users.role_id where users.id = ${actorId})`,
        personId: idIn("users", other),
        personName: personIn(other),
        eventId: idIn("events", eventId),
        eventName: nameIn("events", eventId),
        venueId: idIn("venues", venueId),
        venueName: nameIn("venues", venueId),
        amountPaise,
        details: details || null,
        changes: changes ?? [],
        madeUp: onlyMadeUp(other ? [actorId, other] : [actorId], eventId),
      };
    }),
  ).returning({ id: activity.id });
  return saved.map(({ id }) => id);
}

// Someone with a Google account that is not on the list. They have no row in users.
export const recordStranger = (email: string, details: string) =>
  db.insert(activity).values({ action: "auth.sign-in" satisfies Action, refused: true, actorName: email, details, madeUp: false });

// The parts that are different now. Each part is already written the way people read it.
export function changesBetween(before: Record<string, string>, after: Record<string, string>): ActivityChange[] {
  return Object.entries(after).flatMap(([what, now]) => (before[what] === now ? [] : [{ what, before: before[what] ?? "", after: now }]));
}
