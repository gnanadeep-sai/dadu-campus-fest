// Empties the local database and fills it with a made-up fest that is on its second day right now.
// For demos and the pitch video: npm run db:simulate. It keeps the rooms, the roles, and the people
// who are not made up (without their wallets and passes).
import { randomUUID } from "node:crypto";
import { demoRoles, istTime } from "@fest/shared";
import { eq, inArray, isNull, sql } from "drizzle-orm";
import { env } from "../env";
import { openDemoAccount } from "../modules/auth/demo";
import { randomCode } from "../random-code";
import { db, pool } from "./index";
import { activity, announcements, attendeePasses, bookings, events, festSettings, flexibleChoices, flexibleRequests, gateScans, guests, passes, roles, stalls, users, venues, wallets, walletTransactions } from "./schema";
import { fillActivity } from "./seed-activity";
import { sampleBookings, sampleRequests } from "./seed-bookings";
import { offerOf, sampleEvents } from "./seed-events";

if (!["localhost", "127.0.0.1"].includes(new URL(env.DATABASE_URL).hostname)) {
  throw new Error("This deletes data, so it only runs on a database on this computer");
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const now = Date.now();

// The same "random" numbers every time.
let state = 20261231;
function random() {
  state = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const between = (from: number, to: number) => from + random() * (to - from);
const pick = <T>(list: readonly T[]): T => {
  const one = list[Math.floor(random() * list.length)];
  if (one === undefined) throw new Error("Nothing to pick from");
  return one;
};
const shuffled = <T>(list: readonly T[]) => list.map((one) => [random(), one] as const).sort((a, b) => a[0] - b[0]).map(([, one]) => one);

async function inChunks<T>(rows: T[], save: (some: T[]) => Promise<unknown>) {
  for (let i = 0; i < rows.length; i += 1000) await save(rows.slice(i, i + 1000));
}

// Yesterday was the first day.
const today = new Date(now + 5.5 * HOUR).toISOString().slice(0, 10);
const midnight = istTime(today).getTime() - DAY;
const at = (day: number, hour: number) => midnight + day * DAY + hour * HOUR;
const opens = new Date(at(0, 9));
const closes = new Date(at(4, 1));

const firstNames = [
  "Aarav", "Aditi", "Akash", "Ananya", "Bhavya", "Chirag", "Diya", "Farhan", "Gauri", "Harsh", "Ishita", "Joel", "Kiran", "Lakshmi", "Manav", "Nisha", "Omkar", "Pooja", "Rohan", "Sneha",
  "Tanvi", "Uday", "Varun", "Yamini", "Zoya", "Arnav", "Charvi", "Dhruv", "Esha", "Gautam", "Hema", "Imran", "Jaya", "Kabir", "Meera", "Naveen", "Pranav", "Riya", "Sahil", "Trisha",
];
const lastNames = [
  "Agarwal", "Bose", "Das", "Fernandes", "Gupta", "Iyer", "Joshi", "Khan", "Nair", "Reddy", "Shah", "Rao", "Menon", "Pillai", "Kulkarni", "Mehta",
  "Verma", "Sinha", "Chopra", "Banerjee", "Patel", "Mishra", "Hegde", "Kapoor", "Malik", "Thomas", "Dutta", "Bhat", "Saxena", "Naidu",
];
const crowd = shuffled(firstNames.flatMap((first) => lastNames.map((last) => `${first} ${last}`)));
const clubs = ["Dance Club", "Music Club", "Drama Club", "Photography Club", "Coding Club", "Robotics Club", "Quiz Club", "Literary Club", "Art Club", "Film Club", "Astronomy Club", "Debate Club"];
const menus: Record<string, [string, number][]> = {
  "Chai Junction": [["Masala chai", 20], ["Samosa", 25], ["Bun maska", 40]],
  "Dosa Point": [["Masala dosa", 80], ["Idli plate", 50], ["Filter coffee", 30]],
  "Momo Corner": [["Veg momos", 70], ["Paneer momos", 90]],
  "Frost Bites": [["Kulfi", 40], ["Ice cream cup", 60]],
  "Juice Lab": [["Lime soda", 40], ["Mango shake", 80]],
  "Roll Republic": [["Paneer roll", 90], ["Egg roll", 80]],
  "Waffle Works": [["Classic waffle", 110], ["Chocolate waffle", 140]],
  "Campus Merch": [["Fest T-shirt", 350], ["Sticker pack", 50]],
  "Poster Shop": [["Poster", 60], ["Postcard set", 80]],
  "Chaat Street": [["Pani puri", 40], ["Dahi puri", 60], ["Bhel", 50]],
  "Pizza Lane": [["Pizza slice", 90], ["Garlic bread", 70]],
  "Book Nook": [["Second-hand novel", 120], ["Bookmark", 20]],
};
const stallNames = Object.keys(menus);
const byRole: Record<string, string[]> = {
  coordinator: ["Kavya Menon", "Arjun Pillai", "Neha Kulkarni"],
  security: ["Suresh Yadav", "Latha Kumari"],
  vendor: stallNames,
  club: clubs,
  attendee: crowd.slice(0, 300),
  student: crowd.slice(300),
};
const emailOf = (name: string) => `${name.toLowerCase().replaceAll(" ", ".")}@example.com`;

// ---- Start from nothing ----
await db.execute(sql`truncate activity, announcements, attendee_passes, bookings, event_helpers, events, flexible_choices, flexible_requests,
  gate_scans, guests, passes, sale_notes, sessions, stalls, wallet_transactions, wallets restart identity`);
await db.execute(sql`delete from users where email ilike '%@example.com'`);
await db.execute(sql`update users set updates_seen = 0`);
await db.update(festSettings).set({ bookingsOpenAt: opens, bookingsCloseAt: closes, flexibleBookings: true, acceptingRequests: true });

const roleIds = new Map((await db.select().from(roles)).map(({ id, name }) => [name, id]));
const people = Object.entries(byRole).flatMap(([role, names]) => {
  const roleId = roleIds.get(role);
  if (!roleId) throw new Error(`There is no role called ${role}`);
  return names.map((name) => ({ id: randomUUID(), name, displayName: name, email: emailOf(name), roleId, createdAt: new Date(at(-9, 10)) }));
});
await inChunks(people, (some) => db.insert(users).values(some));
await Promise.all(demoRoles.map((role) => openDemoAccount(role)));
const idOf = (name: string) => {
  const person = people.find((one) => one.name === name);
  if (!person) throw new Error(`Nobody is called ${name}`);
  return person.id;
};
for (const [i, name] of clubs.entries()) await db.update(users).set({ phones: [`+91 00000 ${10001 + i * 11}`] }).where(eq(users.id, idOf(name)));

// ---- Events and their rooms ----
interface Show {
  room: string;
  day: number;
  from: number;
  to: number;
  club: string;
  name: string;
  crowd: number;
  rupees: number;
  limit?: number;
  text?: string;
}
const shows: Show[] = [
  { room: "Main Auditorium", day: 0, from: 10, to: 12, club: "Drama Club", name: "Opening ceremony", crowd: 640, rupees: 0, text: "Lamp lighting, a short play and the full programme." },
  { room: "Main Auditorium", day: 0, from: 14, to: 17, club: "Quiz Club", name: "Quiz final", crowd: 340, rupees: 90 },
  { room: "Main Auditorium", day: 0, from: 18, to: 21.5, club: "Music Club", name: "Battle of the bands", crowd: 700, rupees: 250, text: "Eight campus bands, one trophy." },
  { room: "Open Air Theatre", day: 0, from: 19, to: 23, club: "Dance Club", name: "Street dance battle", crowd: 480, rupees: 150 },
  { room: "Exhibition Hall", day: 0, from: 10, to: 18, club: "Photography Club", name: "Photo walk exhibition", crowd: 300, rupees: 0 },
  { room: "Indoor Sports Hall", day: 0, from: 13, to: 18, club: "Robotics Club", name: "Robot wars", crowd: 410, rupees: 100, text: "Twelve robots. One of them leaves in one piece." },
  { room: "Main Auditorium", day: 1, from: 11, to: 14, club: "Debate Club", name: "Debate final", crowd: 230, rupees: 0 },
  { room: "Main Auditorium", day: 1, from: 16, to: 20, club: "Film Club", name: "Short film festival", crowd: 430, rupees: 90 },
  { room: "Exhibition Hall", day: 1, from: 11, to: 19, club: "Art Club", name: "Live mural", crowd: 260, rupees: 0 },
  { room: "Indoor Sports Hall", day: 1, from: 14, to: 18, club: "Robotics Club", name: "Drone race", crowd: 330, rupees: 100 },
  { room: "Open Air Theatre", day: 1, from: 20, to: 25.5, club: "Music Club", name: "New Year concert", crowd: 860, rupees: 300, limit: 1500, text: "Four bands, one countdown. Gates open at 7:30 pm." },
  { room: "Exhibition Hall", day: 1, from: 21, to: 25, club: "Dance Club", name: "Silent disco", crowd: 190, rupees: 120, limit: 300 },
  { room: "Main Auditorium", day: 1, from: 21.5, to: 25.5, club: "Film Club", name: "Midnight screening", crowd: 150, rupees: 80 },
  { room: "Seminar Hall A", day: 1, from: 22, to: 25, club: "Astronomy Club", name: "Telescope night", crowd: 70, rupees: 0 },
  { room: "Open Air Theatre", day: 2, from: 6, to: 8, club: "Music Club", name: "Sunrise sessions", crowd: 0, rupees: 100, limit: 100, text: "An acoustic set as the sun comes up. Only 100 passes." },
  { room: "Open Air Theatre", day: 2, from: 19, to: 23, club: "Drama Club", name: "Open air play", crowd: 390, rupees: 120 },
  { room: "Open Air Theatre", day: 3, from: 19, to: 24.5, club: "Music Club", name: "Closing night", crowd: 700, rupees: 350, limit: 1800, text: "The last night. Everyone comes." },
];
const allRooms = await db.select().from(venues).where(isNull(venues.deletedAt)).orderBy(venues.name);
const roomOf = (name: string) => {
  const room = allRooms.find((one) => one.name === name);
  if (!room) throw new Error(`There is no room called ${name}`);
  return room;
};
const clubIds = new Map(clubs.map((name) => [name, idOf(name)]));
const deciderId = idOf("Kavya Menon");
const beforeFest = () => between(at(-6, 9), at(-2, 20));
const ownRooms = new Set(shows.map(({ room }) => room));
const small = sampleBookings({ venues: allRooms.filter(({ name }) => !ownRooms.has(name)), clubs: clubIds, deciderId, opens, closes });
const { newEvents, newBookings } = sampleEvents(small);
for (const show of shows) {
  const id = randomUUID();
  const requestedBy = idOf(show.club);
  newEvents.push({ id, organiserId: requestedBy, name: show.name, description: show.text ?? null, visibility: "public", pricePaise: show.rupees * 100, passLimit: show.limit ?? null });
  const room = roomOf(show.room);
  newBookings.push({ eventId: id, venueId: room.id, requestedBy, purpose: show.name, headcount: Math.max(80, Math.round(show.crowd * 1.1)), startsAt: new Date(at(show.day, show.from)), endsAt: new Date(at(show.day, show.to)), status: "approved", decidedBy: deciderId });
}
const eventRows = newEvents.map((event) => ({ ...event, createdAt: new Date(at(-8, 9) + random() * DAY), cancelledAt: event.cancelledAt ? new Date(at(-1, 12)) : null }));
const bookingRows = newBookings.map((booking) => {
  const asked = beforeFest();
  return { ...booking, createdAt: new Date(asked), decidedAt: new Date(asked + between(0.5, 9) * HOUR) };
});
await db.insert(events).values(eventRows);
const savedBookings = await db.insert(bookings).values(bookingRows).onConflictDoNothing().returning();
const booked = new Set(savedBookings.map(({ eventId }) => eventId));
const withoutRoom = eventRows.filter(({ id }) => !booked.has(id)).map(({ id }) => id);
if (withoutRoom.length > 0) await db.delete(events).where(inArray(events.id, withoutRoom));

// Requests for the last two days, which wait for a coordinator.
const samples = sampleRequests({ venues: allRooms, clubs: clubIds, opens, closes });
const waiting = samples.requests.filter(({ earliestStart }) => new Date(earliestStart).getTime() > at(2, 0));
await db.insert(events).values(waiting.map((one) => ({ id: one.eventId, organiserId: one.requestedBy, name: one.purpose, visibility: "public" as const, createdAt: new Date(at(0, 8)), ...offerOf(one.purpose) })));
await db.insert(flexibleRequests).values(waiting.map((one, i) => ({ ...one, createdAt: new Date(at(1, 9) + i * 23 * MINUTE) })).filter(({ createdAt }) => createdAt.getTime() < now));
const waitingIds = new Set((await db.select({ id: flexibleRequests.id }).from(flexibleRequests)).map(({ id }) => id));
await db.insert(flexibleChoices).values(samples.choices.filter(({ requestId }) => waitingIds.has(requestId)));

// ---- Who goes where ----
interface Going {
  userId: string;
  eventId: string;
  organiserId: string;
  pricePaise: number;
  people: number;
  startsAt: number;
  endsAt: number;
  boughtAt: number;
}
const visitors = people.filter(({ roleId }) => roleId === roleIds.get("student") || roleId === roleIds.get("attendee")).map(({ id }) => id);
const busy = new Map<string, [number, number][]>();
const going: Going[] = [];
const publicOnes = savedBookings
  .filter(({ status }) => status === "approved")
  .flatMap((booking) => {
    const event = eventRows.find(({ id }) => id === booking.eventId);
    return event?.visibility === "public" ? [{ booking, event, show: shows.find(({ name }) => name === event.name) }] : [];
  })
  .sort((a, b) => (b.show?.crowd ?? 0) - (a.show?.crowd ?? 0));
for (const { booking, event, show } of publicOnes) {
  const [startsAt, endsAt] = [booking.startsAt.getTime(), booking.endsAt.getTime()];
  const people = event.peoplePerPass ?? 1;
  const wanted = show ? show.crowd : Math.round((booking.headcount / people) * between(0.12, 0.4));
  let given = 0;
  for (const userId of shuffled(visitors)) {
    if (given >= wanted) break;
    const slots = busy.get(userId) ?? [];
    if (slots.some(([from, to]) => from < endsAt && to > startsAt)) continue;
    busy.set(userId, [...slots, [startsAt, endsAt]]);
    const latest = Math.min(startsAt - 20 * MINUTE, now - 5 * MINUTE);
    going.push({ userId, eventId: event.id, organiserId: event.organiserId, pricePaise: event.pricePaise ?? 0, people, startsAt, endsAt, boughtAt: Math.max(at(-2, 10), latest - random() ** 2 * 2.5 * DAY) });
    given++;
  }
}

// ---- Money, in the order it was spent ----
type Step = { at: number } & ({ kind: "pass"; going: Going } | { kind: "stall"; userId: string; stall: string; item: [string, number] });
const steps: Step[] = going.map((one) => ({ at: one.boughtAt, kind: "pass", going: one }));
// How busy the stalls are in each hour, from 9 am: lunch and the evening stand out.
const rush = [2, 3, 4, 8, 14, 11, 5, 5, 7, 9, 12, 13, 9, 5, 2];
const hours = rush.flatMap((weight, i) => Array.from({ length: weight }, () => 9 + i));
for (const day of [0, 1]) {
  for (let i = 0; i < (day === 0 ? 3100 : 3600); i++) {
    const time = at(day, pick(hours) + random());
    const stall = pick([...stallNames, "Chai Junction", "Dosa Point", "Momo Corner", "Chai Junction"]);
    if (time < now - 2 * MINUTE) steps.push({ at: time, kind: "stall", userId: pick(visitors), stall, item: pick(menus[stall] ?? []) });
  }
}
steps.sort((a, b) => a.at - b.at);

const balances = new Map<string, number>();
type Line = typeof walletTransactions.$inferInsert & { id: string; createdAt: Date };
const lines: Line[] = [];
const passRows: (typeof passes.$inferInsert)[] = [];
function change(userId: string, amountPaise: number, time: number, rest: Pick<Line, "kind"> & Partial<Line>) {
  const balanceAfterPaise = (balances.get(userId) ?? 0) + amountPaise;
  balances.set(userId, balanceAfterPaise);
  const line: Line = { id: randomUUID(), userId, amountPaise, balanceAfterPaise, createdAt: new Date(time), requestKey: rest.kind === "refund" ? null : randomUUID(), ...rest };
  lines.push(line);
  return line;
}
function pay(userId: string, paise: number, time: number, rest: Partial<Line>) {
  if ((balances.get(userId) ?? 0) < paise) change(userId, pick([200_00, 300_00, 500_00, 500_00, 1000_00]) + (paise > 200_00 ? 300_00 : 0), time - 60_000, { kind: "coupon" });
  return change(userId, -paise, time, { kind: "payment", ...rest });
}
for (const step of steps) {
  if (step.kind === "stall") {
    const [note, rupees] = step.item;
    const line = pay(step.userId, rupees * 100, step.at, { sellerId: idOf(step.stall), note });
    if (random() < 0.007) change(step.userId, rupees * 100, step.at + 30_000, { kind: "refund", sellerId: idOf(step.stall), refundOf: line.id, note });
    continue;
  }
  const { userId, eventId, organiserId, pricePaise, people, startsAt, endsAt, boughtAt } = step.going;
  const payment = pricePaise > 0 ? pay(userId, pricePaise, boughtAt, { sellerId: organiserId, eventId, note: eventRows.find(({ id }) => id === eventId)?.name ?? null }) : undefined;
  // Most people come, from half an hour before the start until well into the event.
  const arrives = startsAt - 30 * MINUTE + (random() + random()) * 0.5 * Math.min(endsAt - startsAt, 2 * HOUR);
  const came = random() < 0.89 && arrives < now;
  passRows.push({ eventId, userId, people, paymentId: payment?.id ?? null, code: randomCode(), createdAt: new Date(boughtAt), checkedInAt: came ? new Date(Math.max(arrives, boughtAt + MINUTE)) : null, checkedInBy: came ? organiserId : null });
}
lines.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
await inChunks([...balances], (some) => db.insert(wallets).values(some.map(([userId, balancePaise]) => ({ userId, balancePaise }))));
await inChunks(lines, (some) => db.insert(walletTransactions).values(some));
await inChunks(passRows, (some) => db.insert(passes).values(some));
await db.insert(stalls).values(stallNames.map((name, i) => ({ userId: idOf(name), code: String(2417 + i * 613) })));

// ---- The main gate ----
const guards = byRole.security!.map(idOf);
const scans: (typeof gateScans.$inferInsert)[] = [];
const gate = byRole.attendee!.map((name, i) => {
  const userId = idOf(name);
  let isInside = false;
  for (const day of [0, 1]) {
    if (random() < 0.18) continue;
    let time = at(day, between(9.2, 17));
    for (const stay of [between(2, 5), between(0.5, 1.5), between(3, 6)]) {
      if (time > now - MINUTE || time > at(day, 23.4)) break;
      isInside = !isInside;
      scans.push({ userId, direction: isInside ? "in" : "out", scannedAt: new Date(time), scannedBy: pick(guards) });
      time += stay * HOUR;
    }
    // Everyone goes home after the first day.
    if (day === 0 && isInside) {
      isInside = false;
      scans.push({ userId, direction: "out", scannedAt: new Date(at(0, between(23.45, 23.95))), scannedBy: pick(guards) });
    }
  }
  return { userId, code: randomCode(), isInside, earliestEntry: i % 4 ? opens : null, latestEntry: i % 4 ? closes : null };
});
await db.insert(attendeePasses).values(gate);
await inChunks(scans.sort((a, b) => a.scannedAt!.getTime() - b.scannedAt!.getTime()), (some) => db.insert(gateScans).values(some));

// ---- Guests from outside ----
const adminId = (await db.select({ id: users.id }).from(users).where(eq(users.email, "demo.admin@example.com")))[0]?.id;
if (!adminId) throw new Error("Set DEMO_LOGIN=on in .env first: the simulated fest is run by the demo admin");
const invited: [event: string, name: string, reason: string, needs: string | null, status: "approved" | "waiting" | "rejected"][] = [
  ["Opening ceremony", "Kabir Lindqvist", "Chief guest. Lights the lamp and opens the fest.", "Parking for one car", "approved"],
  ["Quiz final", "Dev Hartman", "Quizmaster for the final.", null, "approved"],
  ["Battle of the bands", "Mira Solberg", "Judges the bands. She has toured for eleven years.", "A seat near the stage", "approved"],
  ["Street dance battle", "Tara Whitfield", "Judges the final round.", "Pick-up at the station", "approved"],
  ["Robot wars", "Oscar Bhandari", "Builds rescue robots, and brings one along.", "Two tables, four sockets", "approved"],
  ["Short film festival", "Noor Ellison", "Shows her short film and answers questions.", "HDMI cable", "approved"],
  ["New Year concert", "Rhea Castell", "Sings with the headline band.", "Two wireless microphones", "approved"],
  ["New Year concert", "Ivan Moreno", "Drummer of the headline band.", "Drum kit, sound check at 5 pm", "approved"],
  ["Midnight screening", "Leela Verhoeven", "Introduces the restored film.", null, "approved"],
  ["Open air play", "Asha Lindgren", "Directs the second act on stage.", "Eight cordless microphones", "waiting"],
  ["Closing night", "Theo Marchetti", "Closes the fest with a 60-minute set.", "Sound check at 4 pm, rooms for one night", "waiting"],
  ["Closing night", "Priya Holloway", "Hosts the prize ceremony.", "A dressing room", "waiting"],
  ["Sunrise sessions", "Elio Navarro", "Plays the sitar at sunrise.", "Pick-up at 5 am", "approved"],
  ["Closing night", "Max Brandt", "Wants to sell his own merchandise.", null, "rejected"],
];
await db.insert(guests).values(
  invited.map(([eventName, name, reason, requirements, status]) => {
    const event = eventRows.find((one) => one.name === eventName)!;
    const starts = savedBookings.find(({ eventId }) => eventId === event.id)!.startsAt.getTime();
    const asked = status === "waiting" ? between(at(1, 12), at(1, 19)) : beforeFest();
    const arrived = status === "approved" && starts < now ? new Date(starts - between(35, 110) * MINUTE) : null;
    const slug = name.toLowerCase().replace(" ", ".");
    return {
      eventId: event.id, name, reason, requirements, status, workLink: `https://example.com/${slug}`, email: `${slug}@example.com`, askedAt: new Date(asked),
      decidedAt: status === "waiting" ? null : new Date(asked + 2 * HOUR), decidedBy: status === "waiting" ? null : adminId,
      rejectionReason: status === "rejected" ? "Only the stalls of the fest may sell things" : null,
      code: status === "approved" ? randomCode() : null, arrivedAt: arrived, letInBy: arrived ? pick(guards) : null,
    };
  }),
);

// ---- The log, including what was refused ----
await fillActivity();
const nameOf = new Map<string, string>(people.map(({ id, name }) => [id, name]));
const roleNames = new Map([...roleIds].map(([name, id]) => [id, name]));
const roleOf = new Map<string, string>(people.map(({ id, roleId }) => [id, roleNames.get(roleId) ?? ""]));
const refusals: (typeof activity.$inferInsert)[] = [];
const refusal = (time: number, actorId: string, action: string, details: string, about?: { personId?: string; eventId?: string; amountPaise?: number }) => {
  if (time > now) return;
  const event = eventRows.find(({ id }) => id === about?.eventId);
  refusals.push({
    at: new Date(time), action, refused: true, actorId, actorName: nameOf.get(actorId) ?? null, actorRole: roleOf.get(actorId) ?? null, details, amountPaise: about?.amountPaise ?? null,
    personId: about?.personId ?? null, personName: nameOf.get(about?.personId ?? "") ?? null, eventId: event?.id ?? null, eventName: event?.name ?? null, madeUp: true,
  });
};
for (const pass of shuffled(passRows.filter(({ checkedInAt }) => checkedInAt)).slice(0, 34)) {
  refusal(pass.checkedInAt!.getTime() + between(1, 25) * MINUTE, pass.checkedInBy!, "passes.scan", "This pass was already used", { personId: pass.userId, eventId: pass.eventId });
}
for (let i = 0; i < 27; i++) {
  refusal(at(i % 2, pick(hours) + random()), pick(visitors), "wallet.pay", "Not enough money in your wallet. Nothing was paid", { personId: idOf(pick(stallNames)), amountPaise: pick([80_00, 90_00, 140_00, 350_00]) });
}
for (let i = 0; i < 9; i++) refusal(at(i % 2, between(11, 21)), pick(guards), "gate.in", "Already inside. The exit was not scanned", { personId: idOf(pick(byRole.attendee!)) });
await db.insert(activity).values(refusals);

const messages: [number, string, string][] = [
  [at(0, 8.5), "Welcome to the fest", "Gates open at 9 am. Your passes are under Events."],
  [at(1, 9), "Day 1 is done. Day 2 starts now", "Thank you for a great first day. Drink enough water today."],
  [at(1, 18), "New Year concert: gates open at 7:30 pm", "Please have your pass open before you reach the gate."],
];
for (const [time, title, text] of messages) {
  const [line] = await db.insert(activity).values({ at: new Date(time), action: "announcements.post", actorId: adminId, actorName: "Demo Admin", actorRole: "admin", details: title, madeUp: true }).returning({ id: activity.id });
  if (line) await db.insert(announcements).values({ title, text, ringsAs: line.id, madeUpOnly: true, createdAt: new Date(time) });
}
await db.execute(sql`update users set updates_seen = (select max(id) from activity)`);

console.log(`Simulated fest: ${people.length} people, ${booked.size} events with a room, ${waitingIds.size} waiting requests, ${passRows.length} passes (${passRows.filter(({ checkedInAt }) => checkedInAt).length} used), ${lines.length} wallet lines, ${scans.length} gate scans`);
await pool.end();
