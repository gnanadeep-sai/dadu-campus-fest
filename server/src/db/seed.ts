import { and, count, eq, gt, inArray, isNotNull, isNull, or } from "drizzle-orm";
import { db, pool } from "./index";
import { attendeePasses, bookings, events, festSettings, flexibleChoices, flexibleRequests, guests, roles, users, venues, wallets, walletTransactions } from "./schema";
import { fillActivity } from "./seed-activity";
import { sampleBookings, sampleRequests } from "./seed-bookings";
import { saveTimes } from "../modules/main-gate/attendees";
import { getPasses } from "../modules/passes/passes";
import { ownStall } from "../modules/wallet/stalls";
import { buyCoupon } from "../modules/wallet/wallet";
import { offerOf, popular, sampleEvents, sampleGuests } from "./seed-events";
import { sampleWallets } from "./seed-wallets";

const demoVenues: (typeof venues.$inferInsert)[] = [
  { name: "Main Auditorium", capacity: 800 },
  { name: "Open Air Theatre", capacity: 2000 },
  { name: "Seminar Hall A", capacity: 150 },
  { name: "Dance Studio", capacity: 60 },
  { name: "Seminar Hall B", capacity: 150 },
  { name: "Conference Room", capacity: 40 },
  { name: "Music Room", capacity: 30 },
  { name: "Art Studio", capacity: 45 },
  { name: "Exhibition Hall", capacity: 500 },
  { name: "Indoor Sports Hall", capacity: 600 },
  // Classrooms F101 to F110, F201 to F210, and the same in block G. The first two of each
  // floor are large lecture halls.
  ...["F1", "F2", "G1", "G2"].flatMap((floor) =>
    Array.from({ length: 10 }, (_, i) => ({
      name: `${floor}${String(i + 1).padStart(2, "0")}`,
      capacity: i < 2 ? 300 : i < 6 ? 120 : 60,
    })),
  ),
];

// Everyone below is made up. example.com is reserved for examples, so nobody can own
// one of these addresses or sign in with it.
const coordinators = ["Kavya Menon", "Arjun Pillai", "Neha Kulkarni"];
const vendors = [
  "Chai Junction", "Dosa Point", "Momo Corner", "Frost Bites", "Juice Lab", "Roll Republic",
  "Waffle Works", "Campus Merch", "Poster Shop", "Chaat Street", "Pizza Lane", "Book Nook",
];
const clubs = [
  "Dance Club", "Music Club", "Drama Club", "Photography Club", "Coding Club", "Robotics Club",
  "Quiz Club", "Literary Club", "Art Club", "Film Club", "Astronomy Club", "Debate Club",
];
const firstNames = [
  "Aarav", "Aditi", "Akash", "Ananya", "Bhavya", "Chirag", "Diya", "Farhan", "Gauri", "Harsh",
  "Ishita", "Joel", "Kiran", "Lakshmi", "Manav", "Nisha", "Omkar", "Pooja", "Rohan", "Sneha",
];
const lastNames = ["Agarwal", "Bose", "Das", "Fernandes", "Gupta", "Iyer", "Joshi", "Khan", "Nair", "Reddy", "Shah"];

// The same list every time. Each group of 20 pairs the first names with different last names.
const people = Array.from({ length: 120 }, (_, i) => {
  const first = i % firstNames.length;
  const group = Math.floor(i / firstNames.length);
  return `${firstNames[first]} ${lastNames[(first + group) % lastNames.length]}`;
});

const demoPeople: Record<string, string[]> = {
  coordinator: coordinators,
  vendor: vendors,
  club: clubs,
  attendee: people.slice(0, 40),
  student: people.slice(40),
};

const emailOf = (name: string) => `${name.toLowerCase().replaceAll(" ", ".")}@example.com`;

async function addPeople(byRole: Record<string, string[]>) {
  const rows = (await db.select({ id: roles.id, name: roles.name }).from(roles)).flatMap((role) =>
    (byRole[role.name] ?? []).map((name) => ({ email: emailOf(name), roleId: role.id, name, displayName: name })),
  );
  if (rows.length === 0) return 0;
  return (await db.insert(users).values(rows).onConflictDoNothing().returning({ id: users.id })).length;
}

// Safe to run repeatedly. Existing venues are left unchanged, people are only added when there are
// none of ours, and bookings only when few are left.
const FEW_BOOKINGS = 50;
// Deleted ones count too, so that they do not come back.
const known = new Set((await db.select({ name: venues.name }).from(venues)).map(({ name }) => name.toLowerCase()));
const missing = demoVenues.filter(({ name }) => !known.has(name.toLowerCase()));
const addedVenues = missing.length > 0 ? await db.insert(venues).values(missing).onConflictDoNothing().returning({ id: venues.id }) : [];

const [anyone] = await db.select({ id: users.id }).from(users).where(inArray(users.email, people.map(emailOf))).limit(1);
let addedPeople = anyone ? 0 : await addPeople(demoPeople);

const clubEmails = clubs.map(emailOf);
const [ours] = await db
  .select({ bookings: count() })
  .from(bookings)
  .innerJoin(users, eq(users.id, bookings.requestedBy))
  .where(inArray(users.email, clubEmails));
let addedBookings = 0;
let addedEvents = 0;
const newEventIds: string[] = [];
if ((ours?.bookings ?? 0) < FEW_BOOKINGS) {
  // Bookings need someone who asked and someone who decided.
  const deciders = coordinators.slice(0, 1);
  addedPeople += await addPeople({ club: clubs, coordinator: deciders });
  const involved = await db.select().from(users).where(inArray(users.email, [...clubEmails, ...deciders.map(emailOf)]));
  const idOf = (name: string) => involved.find(({ email }) => email === emailOf(name))?.id;
  const deciderId = idOf(deciders[0] ?? "");
  const [settings] = await db.select().from(festSettings);
  if (!deciderId || !settings) throw new Error("The seed needs a coordinator and the fest settings");

  const rows = sampleBookings({
    venues: await db.select().from(venues).where(isNull(venues.deletedAt)).orderBy(venues.name),
    clubs: new Map(clubs.map((name) => [name, idOf(name) ?? ""])),
    deciderId,
    opens: settings.bookingsOpenAt,
    closes: settings.bookingsCloseAt,
  });
  // Skips any that clash with a booking that is already approved.
  if (rows.length > 0) {
    const { newEvents, newBookings } = sampleEvents(rows);
    await db.transaction(async (tx) => {
      await tx.insert(events).values(newEvents);
      const saved = await tx.insert(bookings).values(newBookings).onConflictDoNothing().returning({ eventId: bookings.eventId });
      const booked = new Set(saved.map(({ eventId }) => eventId));
      // An event whose room was already taken would only repeat the one that has it.
      const skipped = newEvents.filter(({ id }) => !booked.has(id)).map(({ id }) => id);
      if (skipped.length > 0) await tx.delete(events).where(inArray(events.id, skipped));
      newEventIds.push(...newEvents.filter(({ id }) => booked.has(id)).map(({ id }) => id));
    });
    addedBookings = newEventIds.length;
    addedEvents = newEventIds.length;
  }
}

// Only the ones that were never added: placed and withdrawn requests stay in the table.
const found = await db.select().from(users).where(inArray(users.email, clubEmails));
const [settings] = await db.select().from(festSettings);
if (!settings) throw new Error("The seed needs the fest settings");

// Made-up numbers: no real one starts with 00000. Clubs that already have a number keep it.
for (const [i, name] of clubs.entries()) {
  await db
    .update(users)
    .set({ phones: [`+91 00000 ${10001 + i * 11}`, ...(i % 3 === 0 ? [`+91 00000 ${20001 + i * 11}`] : [])] })
    .where(and(eq(users.email, emailOf(name)), eq(users.phones, [])));
}
const samples = sampleRequests({
  venues: await db.select().from(venues).where(isNull(venues.deletedAt)),
  clubs: new Map(clubs.flatMap((name) => found.filter(({ email }) => email === emailOf(name)).map(({ id }) => [name, id]))),
  opens: settings.bookingsOpenAt,
  closes: settings.bookingsCloseAt,
});
const existing = await db.select({ purpose: flexibleRequests.purpose, requestedBy: flexibleRequests.requestedBy }).from(flexibleRequests);
const requests = samples.requests.filter(
  (one) => !existing.some(({ purpose, requestedBy }) => purpose === one.purpose && requestedBy === one.requestedBy),
);
const choices = samples.choices.filter(({ requestId }) => requests.some(({ id }) => id === requestId));
if (requests.length > 0 && settings.flexibleBookings) {
  await db.transaction(async (tx) => {
    // Each asks for a room for an event of its own.
    await tx.insert(events).values(requests.map((one) => ({ id: one.eventId, organiserId: one.requestedBy, name: one.purpose, visibility: "public" as const, ...offerOf(one.purpose) })));
    await tx.insert(flexibleRequests).values(requests);
    if (choices.length > 0) await tx.insert(flexibleChoices).values(choices);
  });
  addedEvents += requests.length;
}

// Every sample stall gets its code now, so it can be paid before anyone has opened its page.
const stallOwners = await db.select({ id: users.id }).from(users).where(inArray(users.email, vendors.map(emailOf)));
for (const { id } of stallOwners) await ownStall(id);

// Pretend payments, only when none of our people has a wallet yet.
const buyers = await db.select({ id: users.id }).from(users).where(inArray(users.email, people.map(emailOf))).orderBy(users.email);
const [anyWallet] = await db.select({ id: wallets.userId }).from(wallets).where(inArray(wallets.userId, buyers.map(({ id }) => id))).limit(1);
let addedLines = 0;
if (!anyWallet && buyers.length > 0) {
  const sellers = await db.select().from(users).where(inArray(users.email, vendors.map(emailOf)));
  const { accounts, lines } = sampleWallets({
    buyerIds: buyers.slice(0, 80).map(({ id }) => id),
    sellers: new Map(sellers.map(({ id, name, email }) => [name ?? email, id])),
    now: new Date(),
  });
  if (lines.length > 0) {
    await db.transaction(async (tx) => {
      await tx.insert(wallets).values(accounts);
      await tx.insert(walletTransactions).values(lines);
    });
    addedLines = lines.length;
  }
}

const buyerIds = buyers.map(({ id }) => id);

// Passes for the events that were just added. Nobody has been let in yet. They are
// bought the same way as on the page, so every balance stays right.
const isNew = [...newEventIds, ...requests.map(({ eventId }) => eventId)];
const forPasses = await db
  .select({ id: events.id, name: events.name, pricePaise: events.pricePaise, people: events.peoplePerPass, passLimit: events.passLimit, bookingId: bookings.id })
  .from(events)
  .leftJoin(bookings, and(eq(bookings.eventId, events.id), eq(bookings.status, "approved")))
  .where(and(inArray(events.id, isNew), eq(events.visibility, "public"), isNull(events.cancelledAt), or(isNull(bookings.id), gt(bookings.endsAt, new Date()))))
  .orderBy(bookings.startsAt, events.id);
const holders = await db
  .select({ id: users.id })
  .from(users)
  .innerJoin(roles, eq(roles.id, users.roleId))
  .where(and(inArray(users.id, buyerIds), eq(roles.canGetPasses, true)))
  .orderBy(users.email);
let addedPasses = 0;
for (const [i, event] of forPasses.entries()) {
  const isPopular = event.name in popular;
  if (!event.bookingId && !isPopular) continue;
  // Every fifth event draws a crowd, the others a few.
  const interested = holders.filter((_, j) => (i * 7 + j * 3) % 10 < (isPopular || i % 5 === 0 ? 4 : 1)).slice(0, event.passLimit ?? undefined);
  // Everyone at once: each person has their own wallet, so nobody waits for anybody.
  const bought = await Promise.all(
    interested.map(async ({ id: userId }) => {
      const wanted = { eventId: event.id, count: 1, pricePaise: event.pricePaise, people: event.people, requestKey: crypto.randomUUID() };
      if ((await getPasses(userId, wanted)).ok) return true;
      const coupon = await buyCoupon(userId, { amountPaise: event.pricePaise > 500_00 ? 1000_00 : 500_00, requestKey: crypto.randomUUID() });
      return coupon.ok && (await getPasses(userId, wanted)).ok;
    }),
  );
  addedPasses += bought.filter(Boolean).length;
}

// Guests, only while there are none: for every third of the first public events that have a room.
let addedGuests = 0;
if ((await db.$count(guests)) === 0) {
  const upcoming = await db
    .select({ id: events.id })
    .from(events)
    .innerJoin(bookings, and(eq(bookings.eventId, events.id), eq(bookings.status, "approved")))
    .innerJoin(users, eq(users.id, events.organiserId))
    .where(and(inArray(users.email, clubEmails), eq(events.visibility, "public"), isNull(events.cancelledAt), gt(bookings.startsAt, new Date())))
    .orderBy(bookings.startsAt, events.id)
    .limit(45);
  const rows = sampleGuests(upcoming.filter((_, i) => i % 3 === 0).map(({ id }) => id));
  if (rows.length > 0) addedGuests = (await db.insert(guests).values(rows).returning({ id: guests.id })).length;
}

// Times at the main gate for our attendees, only while nobody has any. Every fourth has no limit,
// the others may enter on the first day, on all days, or in the first evening.
let addedTimes = 0;
if ((await db.$count(attendeePasses, isNotNull(attendeePasses.earliestEntry))) === 0) {
  const attendees = await db
    .select({ id: users.id })
    .from(users)
    .innerJoin(roles, eq(roles.id, users.roleId))
    .where(and(eq(roles.name, "attendee"), inArray(users.id, buyerIds)))
    .orderBy(users.email);
  const { bookingsOpenAt: opens, bookingsCloseAt: closes } = settings;
  const after = (hours: number) => new Date(opens.getTime() + hours * 3_600_000);
  const windows = [[opens, after(9)], [opens, closes], [after(7), after(14)]] as const;
  const timed = attendees.flatMap(({ id }, i) => {
    const [earliest, latest] = windows[i % 4] ?? [];
    return earliest && latest ? [{ userId: id, earliest, latest }] : [];
  });
  addedTimes = (await db.transaction((tx) => saveTimes(tx, timed))).size;
}

const addedToLog = await fillActivity();

console.log(`Seed complete: added ${addedVenues.length} rooms, ${addedPeople} made-up people, ${addedBookings} bookings, ${requests.length} flexible requests, ${addedLines} wallet lines, ${addedEvents} events, ${addedPasses} passes, ${addedGuests} guests, check-in times for ${addedTimes} attendees, ${addedToLog} lines in the activity log`);
await pool.end();
