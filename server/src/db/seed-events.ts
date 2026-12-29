import { randomCode } from "../random-code";
import type { bookings, events, guests } from "./schema";

const descriptions = ["Everyone is welcome. Come early for a good seat.", "Open to all, no experience needed.", null];
const HOUR = 3_600_000;
const withoutTopic = (name: string) => name.split(":")[0] ?? name; // "Coding contest: Graphs"

// Private events are for getting ready; everything else is open to all.
const forTheClubOnly = ["Rehearsal", "Dance practice"];

// Every booking is for an event. Where the room was refused, the club gave up on the event. Some
// approved ones get a description.
export function sampleEvents(rows: Omit<typeof bookings.$inferInsert, "eventId">[]) {
  const newEvents: (typeof events.$inferInsert & { id: string })[] = [];
  const newBookings = rows.map((row) => {
    const id = crypto.randomUUID();
    newEvents.push({ id, organiserId: row.requestedBy, name: row.purpose, visibility: forTheClubOnly.includes(withoutTopic(row.purpose)) ? "private" : "public", cancelledAt: row.status === "rejected" ? new Date() : null, ...offerOf(row.purpose) });
    return { ...row, eventId: id };
  });
  const approved = newBookings.filter(({ status }) => status === "approved").sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
  approved.filter((_, i) => i % 5 === 0).slice(0, 24).forEach((booking, i) => {
    const id = booking.eventId;
    const event = newEvents.find((one) => one.id === id);
    if (event) Object.assign(event, { description: descriptions[i % descriptions.length] ?? event.description });
  });
  return { newEvents, newBookings };
}

const visitors = [
  { name: "Tara Whitfield", reason: "Judges the dance finals. She has choreographed for two touring companies.", requirements: "Pick-up at the station, a seat close to the stage" },
  { name: "Imran Castell", reason: "Performs a 40-minute stand-up set to open the evening.", requirements: "One wireless microphone, a stool, vegetarian dinner" },
  { name: "Leela Moreno", reason: "Runs the photography workshop and picks the winners of the photo walk.", requirements: "Projector, 30 chairs" },
  { name: "Oscar Bhandari", reason: "Talks about building robots for flood rescue, with a live demo.", requirements: "Two tables, four power sockets, space of 3 by 3 metres" },
  { name: "Mira Solberg", reason: "Plays the closing concert with her band of four.", requirements: "Drum kit, sound check at 4 pm, rooms for one night" },
  { name: "Dev Hartman", reason: "Quizmaster for the final.", requirements: null },
  { name: "Noor Ellison", reason: "Shows her short film and answers questions after it.", requirements: "HDMI cable, a dark room" },
  { name: "Kabir Lindqvist", reason: "Chief guest for the opening ceremony.", requirements: "Parking for one car" },
];
const statuses = ["waiting", "approved", "waiting", "approved", "rejected"] as const;

// Made-up guests, one to three for each of these events.
export const sampleGuests = (eventIds: string[], now = Date.now()): (typeof guests.$inferInsert)[] =>
  eventIds.flatMap((eventId, i) =>
    Array.from({ length: (i % 3) + 1 }, (_, j) => {
      const visitor = visitors[(i * 3 + j) % visitors.length] ?? visitors[0]!;
      const slug = visitor.name.toLowerCase().replace(" ", ".");
      const status = statuses[(i + j) % statuses.length] ?? "waiting";
      const askedAt = new Date(now - (i + 1) * 5 * HOUR - j * HOUR);
      return {
        eventId,
        ...visitor,
        workLink: visitor.name === "Kabir Lindqvist" ? null : `https://example.com/${slug}`,
        email: `${slug}@example.com`,
        askedAt,
        status,
        decidedAt: status === "waiting" ? null : new Date(askedAt.getTime() + 2 * HOUR),
        rejectionReason: status === "rejected" ? "The budget for guests of this event is used up" : null,
        code: status === "approved" ? randomCode() : null,
      };
    }),
  );

// What a pass costs, and up to how many people it lets in when it is more than one. The others are free.
const tickets: Record<string, { rupees: number; people?: number }> = {
  "New Year concert": { rupees: 300 },
  "Closing night": { rupees: 350 },
  "Battle of the bands": { rupees: 250 },
  "Street dance battle": { rupees: 150 },
  "Open air play": { rupees: 120 },
  "One-act plays": { rupees: 100 },
  "Short film festival": { rupees: 180, people: 2 },
  "Quiz final": { rupees: 90, people: 3 },
  "Coding contest": { rupees: 50 },
  "Robot workshop": { rupees: 150 },
  "Live sketching": { rupees: 40 },
  "Star gazing talk": { rupees: 40 },
  "Quiz prelims": { rupees: 60, people: 3 },
  "Photo exhibition": { rupees: 80, people: 4 },
  "Film making workshop": { rupees: 200 },
  "Movie night": { rupees: 100, people: 2 },
  "Acoustic evening": { rupees: 150 },
  "Garba night": { rupees: 400, people: 4 },
  "Stage play": { rupees: 120 },
  "Group dance finals": { rupees: 150 },
  "Mega quiz": { rupees: 90, people: 3 },
  "Robot wars": { rupees: 100 },
  "Unplugged sessions": { rupees: 80 },
  "Salsa workshop": { rupees: 200, people: 2 },
  "Pottery basics": { rupees: 250 },
  "Drone race": { rupees: 100 },
  "Escape room": { rupees: 600, people: 6 },
  "Guitar clinic": { rupees: 100 },
  "Hip hop workshop": { rupees: 100 },
  "Film awards": { rupees: 150 },
};

// A few have a limited number of passes. The first one is sold out.
const limits: Record<string, number> = { "Improv night": 5, "Movie night": 60, "Garba night": 90, "Escape room": 12 };
// And at some, one person can only get a few.
const limitsPerPerson: Record<string, number> = { "Improv night": 1, "Garba night": 2, "Escape room": 1, "New Year concert": 4 };

// These have passes out while their room may still be "to be announced".
export const popular: Record<string, string> = {
  "Movie night": "Three short films and one long one. Bring a blanket.",
  "Acoustic evening": "Unplugged sets from six campus bands.",
  "Garba night": "Live music until late. Sticks are provided.",
  "Stage play": "A comedy in two acts.",
  "Improv night": "You shout the ideas, we act them out.",
  "Open mic": "Songs, poems and jokes. Sign up at the door.",
};

// What the schedule says about an event with this name.
export const offerOf = (name: string) => ({
  description: popular[name] ?? null,
  pricePaise: (tickets[withoutTopic(name)]?.rupees ?? 0) * 100,
  peoplePerPass: tickets[withoutTopic(name)]?.people ?? 1,
  passLimit: limits[name] ?? null,
  passesPerPerson: limitsPerPerson[name] ?? null,
});
