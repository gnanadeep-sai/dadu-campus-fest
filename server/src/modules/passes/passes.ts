import { formatRupees, type NewPass, type Pass } from "@fest/shared";
import { and, eq, isNotNull, sql } from "drizzle-orm";
import { db } from "../../db";
import { bookings, events, passes, users, venues, wallets, walletTransactions } from "../../db/schema";
import { randomCode } from "../../random-code";
import { type Outcome, refuse } from "../bookings/bookings";
import { eventColumns, NO_EVENT, roomOfEvent, withIsoTimes } from "../events/events";
import { payForPass } from "../wallet/wallet";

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
    .orderBy(sql`${bookings.startsAt} asc nulls last`, passes.id);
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

// A pass is kept: only the club can take it away. The size of the room does not limit how many
// passes are given out, only the club's own limit does. They are available before there is a room, too.
export function getPass(userId: string, { eventId, pricePaise, people }: NewPass): Promise<Outcome> {
  return db.transaction(async (tx) => {
    // Keeps the club from changing the price or cancelling until this is done, and makes everyone
    // who wants a pass for this event wait in line, so the last one is never given out twice.
    const [event] = await tx.select().from(events).where(eq(events.id, eventId)).for("no key update");
    const mine = and(eq(passes.eventId, eventId), eq(passes.userId, userId));
    // Two requests of one person wait for each other here, so nobody pays twice.
    const [wallet] = await tx.select().from(wallets).where(eq(wallets.userId, userId)).for("update");
    const [existing] = await tx.select({ id: passes.id }).from(passes).where(mine);

    // Someone who was not added must not even learn that a private event exists.
    if (!event || (event.visibility === "private" && !existing)) return refuse(404, NO_EVENT);
    if (event.cancelledAt) return refuse(409, "This event was cancelled");
    const [room] = await tx.select().from(bookings).where(and(eq(bookings.eventId, eventId), eq(bookings.status, "approved")));
    if (room && room.endsAt <= new Date()) return refuse(409, "This event is already over");
    if (existing) return { ok: true, id: existing.id }; // asking twice gives the same pass
    if (event.organiserId === userId) return refuse(409, "This is your own event");
    if (event.pricePaise !== pricePaise) {
      return refuse(409, `The price changed: this pass is now ${event.pricePaise > 0 ? formatRupees(event.pricePaise) : "free"}. Nothing was paid`);
    }
    if (event.peoplePerPass !== people) {
      return refuse(409, `This pass now lets in ${event.peoplePerPass === 1 ? "one person" : `${event.peoplePerPass} people`}. Look again before you get it`);
    }

    if (!event.passesOpen) return refuse(409, "The club has stopped passes for this event. Nothing was paid");
    if (event.passLimit !== null) {
      const given = await tx.$count(passes, and(eq(passes.eventId, eventId), isNotNull(passes.userId)));
      if (given >= event.passLimit) return refuse(409, "All passes for this event are gone. Nothing was paid");
    }

    let paymentId: string | null = null;
    if (event.pricePaise > 0) {
      if (!wallet || wallet.balancePaise < event.pricePaise) {
        return refuse(409, `Your wallet has ${formatRupees(wallet?.balancePaise ?? 0)}, and this pass costs ${formatRupees(event.pricePaise)}. Buy a coupon first`);
      }
      paymentId = await payForPass(tx, { userId, event });
    }
    const [added] = await tx
      .insert(passes)
      .values({ eventId, userId, people, paymentId, code: randomCode() })
      .onConflictDoNothing({ target: [passes.eventId, passes.userId] })
      .returning({ id: passes.id });
    if (added) return { ok: true, id: added.id };
    if (paymentId) throw new Error("A paid pass was not saved"); // undoes the payment too
    const [other] = await tx.select({ id: passes.id }).from(passes).where(mine);
    return other ? { ok: true, id: other.id } : refuse(409, "The club just took this pass away. Please try again");
  });
}

// A guest's pass is made the first time they look at an invitation they have accepted. The insert
// itself checks the answer, so someone who has just declined never gets one.
export async function guestPass(guestId: string): Promise<{ code: string; checkedInAt: string | null } | null> {
  const find = async () => (await db.select().from(passes).where(eq(passes.guestId, guestId)))[0];
  let pass = await find();
  if (!pass) {
    await db.execute(sql`
      insert into passes (event_id, guest_id, code)
      select event_id, id, ${randomCode()} from guests where id = ${guestId} and status = 'accepted'
      on conflict do nothing`);
    pass = await find();
  }
  return pass ? { code: pass.code, checkedInAt: pass.checkedInAt?.toISOString() ?? null } : null;
}
