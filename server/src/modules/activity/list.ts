import { type ActivityFilter, type ActivityLine, activityActions, activityLabels, type FindKind, type Found, LINES_PER_PAGE, pagesFor } from "@fest/shared";
import { and, asc, desc, eq, gte, ilike, inArray, lt, lte, or, type SQL, sql } from "drizzle-orm";
import { db } from "../../db";
import { personName } from "../../db/person-name";
import { activity, bookings, events, users, venues } from "../../db/schema";
import { shortTime } from "../../short-time";

const MOST_FOUND = 8;
const allWords = (text: string) => text.split(/\s+/).filter(Boolean);
// % and _ mean "anything" in a search, so mark typed ones as ordinary characters.
const containing = (word: string) => `%${word.replace(/[\\%_]/g, "\\$&")}%`;

// Every word has to be somewhere in the line, so "drama refund" finds refunds of the Drama Club.
function hasWords(search: string): SQL | undefined {
  const { actorName, personName: person, eventName, venueName, details, action, changes } = activity;
  const everything = sql`concat_ws(' ', ${actorName}, ${person}, ${eventName}, ${venueName}, ${details}, ${action}, ${changes}::text)`;
  return and(
    ...allWords(search).map((word) => {
      const actions = activityActions.filter((name) => activityLabels[name].toLowerCase().includes(word.toLowerCase()));
      return or(ilike(everything, containing(word)), actions.length > 0 ? inArray(action, actions) : undefined);
    }),
  );
}

function matching({ search, actions, outcome, person, part, role, event, venue, from, until, least, most }: ActivityFilter, madeUpOnly: boolean): SQL | undefined {
  const isPerson = person && { actor: eq(activity.actorId, person), person: eq(activity.personId, person), any: or(eq(activity.actorId, person), eq(activity.personId, person)) }[part];
  return and(
    madeUpOnly ? eq(activity.madeUp, true) : undefined,
    hasWords(search),
    actions.length > 0 ? inArray(activity.action, actions) : undefined,
    outcome ? eq(activity.refused, outcome === "refused") : undefined,
    isPerson || undefined,
    role ? eq(activity.actorRole, role) : undefined,
    event ? eq(activity.eventId, event) : undefined,
    venue ? eq(activity.venueId, venue) : undefined,
    from ? gte(activity.at, new Date(from)) : undefined,
    until ? lt(activity.at, new Date(until)) : undefined,
    least !== undefined ? gte(activity.amountPaise, least) : undefined,
    most !== undefined ? lte(activity.amountPaise, most) : undefined,
  );
}

const named = (id: string | null, name: string | null) => (id && name ? { id, name } : null);
const knownAction = (action: string) => activityActions.find((known) => known === action) ?? "other.refused";

export async function listActivity(filter: ActivityFilter, madeUpOnly: boolean) {
  const where = matching(filter, madeUpOnly);
  const place = pagesFor(await db.$count(activity, where), filter.page);
  const order = filter.order === "newest" ? desc : asc;
  const rows = await db
    .select()
    .from(activity)
    .where(where)
    .orderBy(order(activity.at), order(activity.id))
    .limit(LINES_PER_PAGE)
    .offset((place.page - 1) * LINES_PER_PAGE);
  const lines = rows.map((row): ActivityLine => {
    const actor = named(row.actorId, row.actorName);
    return {
      id: row.id,
      at: row.at.toISOString(),
      action: knownAction(row.action),
      outcome: row.refused ? "refused" : "done",
      actor: actor && { ...actor, role: row.actorRole ?? "" },
      stranger: actor ? null : row.actorName,
      person: named(row.personId, row.personName),
      event: named(row.eventId, row.eventName),
      venue: named(row.venueId, row.venueName),
      amountPaise: row.amountPaise,
      details: row.details,
      changes: row.changes,
    };
  });
  return { lines, ...place };
}

// People, events or venues for the filter, while someone types.
export async function find(kind: FindKind, search: string, madeUpOnly: boolean): Promise<Found[]> {
  const pattern = containing(search);
  const ofMadeUp = madeUpOnly ? ilike(users.email, "%@example.com") : undefined;
  if (kind === "person") {
    return db
      .select({ id: users.id, name: personName(), about: users.email })
      .from(users)
      .where(and(ofMadeUp, or(ilike(users.displayName, pattern), ilike(users.email, pattern))))
      .orderBy(sql`lower(${personName()})`, users.id)
      .limit(MOST_FOUND);
  }
  if (kind === "venue") {
    const found = await db.select({ id: venues.id, name: venues.name }).from(venues).where(ilike(venues.name, pattern)).orderBy(asc(venues.name)).limit(MOST_FOUND);
    return found.map((venue) => ({ ...venue, about: null }));
  }
  // Many events have the same name, so their club and time tell them apart.
  const found = await db
    .select({ id: events.id, name: events.name, club: personName(), startsAt: bookings.startsAt })
    .from(events)
    .innerJoin(users, eq(users.id, events.organiserId))
    .leftJoin(bookings, and(eq(bookings.eventId, events.id), eq(bookings.status, "approved")))
    .where(and(ofMadeUp, ilike(events.name, pattern)))
    .orderBy(sql`lower(${events.name})`, sql`${bookings.startsAt} asc nulls last`, events.id)
    .limit(MOST_FOUND);
  return found.map(({ club, startsAt, ...event }) => ({ ...event, about: startsAt ? `${club}, ${shortTime(startsAt)}` : club }));
}

