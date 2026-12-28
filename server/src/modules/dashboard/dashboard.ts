import type { Dashboard } from "@fest/shared";
import { and, asc, count, countDistinct, desc, eq, gt, isNull, lte, type SQL, sql } from "drizzle-orm";
import { db } from "../../db";
import { personName } from "../../db/person-name";
import { attendeePasses, bookings, events, flexibleRequests, guests, passes, users, venues, walletTransactions } from "../../db/schema";
import { notOver as eventNotOver, roomOfEvent } from "../events/events";
import { admitted, expected } from "../passes/gate";

const LIST_LENGTH = 6;

const withIsoTimes = <T extends { startsAt: Date; endsAt: Date }>(row: T) => ({ ...row, startsAt: row.startsAt.toISOString(), endsAt: row.endsAt.toISOString() });
const { amountPaise, kind, sellerId } = walletTransactions;

// Midnight in India, whatever the clock of the server is set to.
const startOfToday = sql`(date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata')`;

// Payments are negative and refunds positive, because they are written from the buyer's side.
// Turned around and added up, that is what the stalls earned.
const earned = sql<number>`coalesce(-sum(${amountPaise}) filter (where ${kind} in ('payment', 'refund')), 0)`.mapWith(Number);

// "repeatable read" makes every query below see the database as it was at one moment, so the
// numbers always fit together, even while people keep paying and checking in.
export function getDashboard(): Promise<Dashboard> {
  return db.transaction(
    async (tx) => {
      const at = new Date();

      // Requests nobody has decided, leaving out those whose time has passed.
      const flexible = and(eq(flexibleRequests.status, "waiting"), gt(flexibleRequests.latestEnd, at));
      const exact = and(eq(bookings.status, "pending"), gt(bookings.startsAt, at));
      const waiting = (await tx.$count(flexibleRequests, flexible)) + (await tx.$count(bookings, exact));
      const oldestFlexible = await tx
        .select({ id: flexibleRequests.id, purpose: flexibleRequests.purpose, requestedBy: personName(), headcount: flexibleRequests.headcount, askedAt: flexibleRequests.createdAt })
        .from(flexibleRequests)
        .innerJoin(users, eq(users.id, flexibleRequests.requestedBy))
        .where(flexible)
        .orderBy(asc(flexibleRequests.createdAt), flexibleRequests.id)
        .limit(LIST_LENGTH);
      const oldestExact = await tx
        .select({ id: bookings.id, purpose: bookings.purpose, requestedBy: personName(), headcount: bookings.headcount, askedAt: bookings.createdAt })
        .from(bookings)
        .innerJoin(users, eq(users.id, bookings.requestedBy))
        .where(exact)
        .orderBy(asc(bookings.createdAt), bookings.id)
        .limit(LIST_LENGTH);
      const oldest = [...oldestFlexible, ...oldestExact]
        .sort((a, b) => a.askedAt.getTime() - b.askedAt.getTime())
        .slice(0, LIST_LENGTH)
        .map((one) => ({ ...one, askedAt: one.askedAt.toISOString() }));

      const notOver = and(eq(bookings.status, "approved"), gt(bookings.endsAt, at));
      const approved = await tx.$count(bookings, notOver);
      const rooms = await tx.$count(venues);
      const [inUse] = await tx
        .select({ rooms: countDistinct(bookings.venueId) })
        .from(bookings)
        .where(and(notOver, lte(bookings.startsAt, at)));
      const next = await tx
        .select({ id: bookings.id, purpose: bookings.purpose, venue: venues.name, startsAt: bookings.startsAt, endsAt: bookings.endsAt })
        .from(bookings)
        .innerJoin(venues, eq(venues.id, bookings.venueId))
        .where(notOver)
        .orderBy(asc(bookings.startsAt), bookings.id)
        .limit(LIST_LENGTH);

      const [money] = await tx
        .select({
          totalPaise: earned,
          todayPaise: sql<number>`coalesce(-sum(${amountPaise}) filter (where ${kind} in ('payment', 'refund') and ${walletTransactions.createdAt} >= ${startOfToday}), 0)`.mapWith(Number),
          couponsPaise: sql<number>`coalesce(sum(${amountPaise}) filter (where ${kind} = 'coupon'), 0)`.mapWith(Number),
        })
        .from(walletTransactions);
      const topStalls = await tx
        .select({ id: users.id, name: personName(), totalPaise: earned })
        .from(walletTransactions)
        .innerJoin(users, eq(users.id, sellerId))
        .groupBy(users.id)
        .having(gt(earned, 0))
        .orderBy(desc(earned), users.id)
        .limit(LIST_LENGTH);

      const [people] = await tx
        .select({
          total: admitted,
          today: sql<number>`coalesce(sum(${passes.people}) filter (where ${passes.checkedInAt} >= ${startOfToday}), 0)`.mapWith(Number),
        })
        .from(passes);
      const guestsWith = (condition: SQL) => sql<number>`count(*) filter (where ${condition})`.mapWith(Number);
      const [guestList] = await tx
        .select({ approved: guestsWith(eq(guests.status, "approved")), arrived: count(guests.arrivedAt), waiting: guestsWith(sql`${guests.status} = 'waiting' and ${eventNotOver()}`) })
        .from(guests)
        .innerJoin(events, and(eq(events.id, guests.eventId), isNull(events.cancelledAt)))
        .leftJoin(bookings, roomOfEvent);
      const [inside] = await tx.select({ people: count() }).from(attendeePasses).where(eq(attendeePasses.isInside, true));
      const nextEvents = await tx
        .select({
          id: events.id,
          name: events.name,
          venue: venues.name,
          startsAt: bookings.startsAt,
          endsAt: bookings.endsAt,
          admitted,
          expected,
        })
        .from(events)
        .innerJoin(bookings, roomOfEvent)
        .innerJoin(venues, eq(venues.id, bookings.venueId))
        .leftJoin(passes, eq(passes.eventId, events.id))
        .where(notOver)
        .groupBy(events.id, bookings.id, venues.id)
        .orderBy(asc(bookings.startsAt), events.id)
        .limit(LIST_LENGTH);

      return {
        at: at.toISOString(),
        approvals: { waiting, oldest },
        bookings: { approved, rooms, roomsInUse: inUse?.rooms ?? 0, next: next.map(withIsoTimes) },
        sales: { todayPaise: money?.todayPaise ?? 0, totalPaise: money?.totalPaise ?? 0, couponsPaise: money?.couponsPaise ?? 0, topStalls },
        guests: { waiting: guestList?.waiting ?? 0, approved: guestList?.approved ?? 0, arrived: guestList?.arrived ?? 0, attendeesInside: inside?.people ?? 0 },
        footfall: { today: people?.today ?? 0, total: people?.total ?? 0, events: nextEvents.map(withIsoTimes) },
      };
    },
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );
}
