import { eq, inArray } from "drizzle-orm";
import { db, pool } from "./index";
import { bookings, festSettings, flexibleChoices, flexibleRequests, roles, users, venues, wallets, walletTransactions } from "./schema";
import { sampleBookings, sampleRequests } from "./seed-bookings";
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

// Safe to run repeatedly. Existing venues are left unchanged, and people and bookings are only
// added when there are none of ours, so whatever an admin removed stays removed.
const addedVenues = await db.insert(venues).values(demoVenues).onConflictDoNothing().returning({ id: venues.id });

const [anyone] = await db.select({ id: users.id }).from(users).where(inArray(users.email, people.map(emailOf))).limit(1);
let addedPeople = anyone ? 0 : await addPeople(demoPeople);

const clubEmails = clubs.map(emailOf);
const [anyBooking] = await db
  .select({ id: bookings.id })
  .from(bookings)
  .innerJoin(users, eq(users.id, bookings.requestedBy))
  .where(inArray(users.email, clubEmails))
  .limit(1);
let addedBookings = 0;
if (!anyBooking) {
  // Bookings need someone who asked and someone who decided.
  const deciders = coordinators.slice(0, 1);
  addedPeople += await addPeople({ club: clubs, coordinator: deciders });
  const involved = await db.select().from(users).where(inArray(users.email, [...clubEmails, ...deciders.map(emailOf)]));
  const idOf = (name: string) => involved.find(({ email }) => email === emailOf(name))?.id;
  const deciderId = idOf(deciders[0] ?? "");
  const [settings] = await db.select().from(festSettings);
  if (!deciderId || !settings) throw new Error("The seed needs a coordinator and the fest settings");

  const rows = sampleBookings({
    venues: await db.select().from(venues).orderBy(venues.name),
    clubs: new Map(clubs.map((name) => [name, idOf(name) ?? ""])),
    deciderId,
    opens: settings.bookingsOpenAt,
    closes: settings.bookingsCloseAt,
  });
  // Skips any that clash with a booking that is already approved.
  if (rows.length > 0) {
    addedBookings = (await db.insert(bookings).values(rows).onConflictDoNothing().returning({ id: bookings.id })).length;
  }
}

// Only the ones that were never added: placed and withdrawn requests stay in the table.
const found = await db.select().from(users).where(inArray(users.email, clubEmails));
const [settings] = await db.select().from(festSettings);
if (!settings) throw new Error("The seed needs the fest settings");
const samples = sampleRequests({
  venues: await db.select().from(venues),
  clubs: new Map(clubs.flatMap((name) => found.filter(({ email }) => email === emailOf(name)).map(({ id }) => [name, id]))),
  opens: settings.bookingsOpenAt,
  closes: settings.bookingsCloseAt,
});
const existing = await db.select({ purpose: flexibleRequests.purpose, requestedBy: flexibleRequests.requestedBy }).from(flexibleRequests);
const requests = samples.requests.filter(
  (one) => !existing.some(({ purpose, requestedBy }) => purpose === one.purpose && requestedBy === one.requestedBy),
);
const choices = samples.choices.filter(({ requestId }) => requests.some(({ id }) => id === requestId));
if (requests.length > 0) {
  await db.transaction(async (tx) => {
    await tx.insert(flexibleRequests).values(requests);
    if (choices.length > 0) await tx.insert(flexibleChoices).values(choices);
  });
}

// Pretend payments, only when none of our people has a wallet yet.
const buyers = await db.select({ id: users.id }).from(users).where(inArray(users.email, people.map(emailOf))).orderBy(users.email);
const [anyWallet] = await db.select({ id: wallets.userId }).from(wallets).where(inArray(wallets.userId, buyers.map(({ id }) => id))).limit(1);
let addedLines = 0;
if (!anyWallet && buyers.length > 0) {
  // Payments need stalls, so removed ones come back.
  addedPeople += await addPeople({ vendor: vendors });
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

console.log(`Seed complete: added ${addedVenues.length} venues, ${addedPeople} made-up people, ${addedBookings} bookings, ${requests.length} flexible requests, ${addedLines} wallet lines`);
await pool.end();
