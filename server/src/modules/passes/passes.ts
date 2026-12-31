import { formatRupees, type NewPasses, type Pass, passesText } from "@fest/shared";
import { and, eq, isNull, sql } from "drizzle-orm";
import { db } from "../../db";
import { bookings, events, passes, users, venues, wallets, walletTransactions } from "../../db/schema";
import { inTurn } from "../../in-turn";
import { type Outcome, refuse } from "../../outcome";
import { randomCode } from "../../random-code";
import { record } from "../activity/record";
import { eventColumns, NO_EVENT, roomOfEvent, withIsoTimes } from "../events/events";
import { payForPasses } from "../wallet/wallet";

export async function listPasses(userId: string): Promise<Pass[]> {
  const rows = await db
    .select({ pass: passes, paid: walletTransactions.amountPaise, cancelledAt: events.cancelledAt, ...eventColumns })
    .from(passes)
    .innerJoin(events, eq(events.id, passes.eventId))
    .innerJoin(users, eq(users.id, events.organiserId))
    .leftJoin(bookings, roomOfEvent)
    .leftJoin(venues, eq(venues.id, bookings.venueId))
    .leftJoin(walletTransactions, eq(walletTransactions.id, passes.paymentId))
    .where(eq(passes.userId, userId))
    .orderBy(sql`${bookings.startsAt} asc nulls last`, passes.eventId, passes.createdAt, passes.requestKey, passes.requestPlace);
  return rows.map(({ pass, paid, cancelledAt, ...event }) => ({
    id: pass.id,
    code: pass.code,
    people: pass.people,
    checkedInAt: pass.checkedInAt?.toISOString() ?? null,
    paidPaise: -(paid ?? 0),
    cancelled: cancelledAt !== null,
    event: withIsoTimes(event),
  }));
}

const SOLD_OUT = "All passes for this event are gone. Nothing was paid";

// A quick look without any locks, for the many who come too late for a popular event. A request that
// already got its passes is not refused here, because it may just be repeated.
async function isSoldOut({ eventId, requestKey }: NewPasses): Promise<boolean> {
  const [event] = await db
    .select({
      taken: sql<number>`count(${passes.id})`.mapWith(Number),
      limit: events.passLimit,
      repeated: sql<boolean>`coalesce(bool_or(${passes.requestKey} = ${requestKey}), false)`,
    })
    .from(events)
    .leftJoin(passes, eq(passes.eventId, events.id))
    .where(and(eq(events.id, eventId), eq(events.visibility, "public"), eq(events.passesOpen, true), isNull(events.cancelledAt)))
    .groupBy(events.id);
  return !!event && event.limit !== null && event.taken >= event.limit && !event.repeated;
}

export const getPasses = (userId: string, wanted: NewPasses): Promise<Outcome> =>
  inTurn(wanted.eventId, async () => ((await isSoldOut(wanted)) ? refuse(409, SOLD_OUT) : givePasses(userId, wanted)));

// A pass is kept: only the club can take it away. The size of the room does not limit how many
// passes are given out, only the club's own limits do. They are available before there is a room, too.
// Either all the passes someone asks for are given out, or none.
function givePasses(userId: string, { eventId, count, pricePaise, people, requestKey }: NewPasses): Promise<Outcome> {
  return db.transaction(async (tx) => {
    // Keeps the club from changing the price or cancelling until this is done, and makes everyone
    // who wants a pass for this event wait in line. So the last one is never given out twice, and
    // nobody gets past the limit per person by asking twice at once.
    const [event] = await tx.select().from(events).where(eq(events.id, eventId)).for("no key update");
    const [wallet] = await tx.select().from(wallets).where(eq(wallets.userId, userId)).for("update");
    const mine = await tx.select({ id: passes.id, requestKey: passes.requestKey }).from(passes).where(and(eq(passes.eventId, eventId), eq(passes.userId, userId)));

    // Someone who was not added must not even learn that a private event exists.
    if (!event || (event.visibility === "private" && mine.length === 0)) return refuse(404, NO_EVENT);
    const before = mine.find((pass) => pass.requestKey === requestKey);
    if (before) return { ok: true, id: before.id }; // the same request again, so nothing is added or paid
    if (event.cancelledAt) return refuse(409, "This event was cancelled");
    const [room] = await tx.select().from(bookings).where(and(eq(bookings.eventId, eventId), eq(bookings.status, "approved")));
    if (room && room.endsAt <= new Date()) return refuse(409, "This event is already over");
    if (event.visibility === "private") return refuse(409, "Only the club gives out passes for a private event");
    if (event.organiserId === userId) return refuse(409, "This is your own event");
    if (event.pricePaise !== pricePaise) {
      return refuse(409, `The price changed: a pass is now ${event.pricePaise > 0 ? formatRupees(event.pricePaise) : "free"}. Nothing was paid`);
    }
    if (event.peoplePerPass !== people) {
      return refuse(409, `A pass now lets in ${event.peoplePerPass === 1 ? "one person" : `up to ${event.peoplePerPass} people`}. Look again before you get it`);
    }

    if (!event.passesOpen) return refuse(409, "The club has stopped passes for this event. Nothing was paid");
    if (event.passesPerPerson !== null && mine.length + count > event.passesPerPerson) {
      const have = mine.length > 0 ? `, and you have ${mine.length}` : "";
      return refuse(409, `One person can get at most ${passesText(event.passesPerPerson)} for this event${have}. Nothing was paid`);
    }
    if (event.passLimit !== null) {
      const left = event.passLimit - (await tx.$count(passes, eq(passes.eventId, eventId)));
      if (left <= 0) return refuse(409, SOLD_OUT);
      if (count > left) return refuse(409, `Only ${passesText(left)} left for this event. Nothing was paid`);
    }

    let paymentIds: string[] = [];
    if (event.pricePaise > 0) {
      const total = event.pricePaise * count;
      if (!wallet || wallet.balancePaise < total) {
        return refuse(409, `Your wallet has ${formatRupees(wallet?.balancePaise ?? 0)}, and ${count === 1 ? "this pass costs" : `these ${count} passes cost`} ${formatRupees(total)}. Buy a coupon first`);
      }
      // Each pass has its own payment, so the club can take back one of them and refund only that.
      paymentIds = await payForPasses(tx, { userId, event, count });
    }
    const rows = Array.from({ length: count }, (_, i) => ({ eventId, userId, people, paymentId: paymentIds[i], requestKey, requestPlace: i + 1, code: randomCode() }));
    const [first] = await tx.insert(passes).values(rows).returning({ id: passes.id });
    if (!first) throw new Error("The passes were not saved"); // undoes the payment too
    await record(tx, { action: "passes.get", eventId, personId: event.organiserId, amountPaise: event.pricePaise > 0 ? event.pricePaise * count : undefined, details: `${passesText(count)}${people > 1 ? `, each for up to ${people} people` : ""}` });
    return { ok: true, id: first.id };
  });
}
