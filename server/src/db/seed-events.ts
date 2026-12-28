import { randomBytes } from "node:crypto";
import { sha256 } from "../sha256";
import type { bookings, events, guests } from "./schema";

const descriptions = ["Everyone is welcome. Come early for a good seat.", "Open to all, no experience needed.", null];
const visitors = [
  "Tara Whitfield", "Imran Castell", "Leela Moreno", "Oscar Bhandari", "Mira Solberg", "Dev Hartman",
  "Noor Ellison", "Kabir Lindqvist", "Asha Renner", "Vikram Okafor", "Elena Prakash", "Sami Verghese",
];
const arrangements = ["Pick-up at the main gate, two microphones", "Vegetarian dinner", "Guest house, one night", null];

const HOUR = 3_600_000;

// Private events are for getting ready; everything else is open to all.
const forTheClubOnly = ["Rehearsal", "Dance practice"];

// Every booking is for an event. Where the room was refused, the club gave up on the event. Every
// fifth approved one has made-up guests. Nobody has their links; a club can make a new one.
export function sampleEvents(rows: Omit<typeof bookings.$inferInsert, "eventId">[]) {
  const newEvents: (typeof events.$inferInsert & { id: string })[] = [];
  const newGuests: (typeof guests.$inferInsert)[] = [];
  const newBookings = rows.map((row) => {
    const id = crypto.randomUUID();
    newEvents.push({ id, organiserId: row.requestedBy, name: row.purpose, visibility: forTheClubOnly.includes(row.purpose) ? "private" : "public", cancelledAt: row.status === "rejected" ? new Date() : null, ...offerOf(row.purpose) });
    return { ...row, eventId: id };
  });
  const approved = newBookings.filter(({ status }) => status === "approved").sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
  approved.filter((_, i) => i % 5 === 0).slice(0, 24).forEach((booking, i) => {
    const id = booking.eventId;
    const event = newEvents.find((one) => one.id === id);
    if (event) Object.assign(event, { description: descriptions[i % descriptions.length] ?? event.description });
    for (let j = 0; j < i % 5; j++) {
      const name = visitors[(i * 3 + j) % visitors.length] ?? "Guest";
      const status = (["accepted", "invited", "accepted", "declined"] as const)[(i + j) % 4] ?? "invited";
      newGuests.push({
        eventId: id,
        kind: j === 0 ? "performer" : "guest",
        name,
        email: `${name.toLowerCase().replaceAll(" ", ".")}@example.com`,
        arrivesAt: j === 0 ? new Date(booking.startsAt.getTime() - HOUR) : null,
        logistics: arrangements[(i + j) % arrangements.length] ?? null,
        linkHash: sha256(randomBytes(32).toString("hex")),
        status,
        answeredAt: status === "invited" ? null : new Date(),
      });
    }
  });
  return { newEvents, newGuests, newBookings };
}

// What a pass costs, and how many people it lets in when it is more than one. The others are free.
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
  pricePaise: (tickets[name]?.rupees ?? 0) * 100,
  peoplePerPass: tickets[name]?.people ?? 1,
  passLimit: limits[name] ?? null,
});
