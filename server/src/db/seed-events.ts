import { createHash, randomBytes } from "node:crypto";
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
    newEvents.push({ id, organiserId: row.requestedBy, name: row.purpose, visibility: forTheClubOnly.includes(row.purpose) ? "private" : "public", cancelledAt: row.status === "rejected" ? new Date() : null });
    return { ...row, eventId: id };
  });
  const approved = newBookings.filter(({ status }) => status === "approved").sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
  approved.filter((_, i) => i % 5 === 0).slice(0, 24).forEach((booking, i) => {
    const id = booking.eventId;
    const event = newEvents.find((one) => one.id === id);
    if (event) Object.assign(event, { description: descriptions[i % descriptions.length] ?? null });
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
        linkHash: createHash("sha256").update(randomBytes(32)).digest("hex"),
        status,
        answeredAt: status === "invited" ? null : new Date(),
      });
    }
  });
  return { newEvents, newGuests, newBookings };
}

// Public events that may still be waiting for a room, so people get passes while it says "to be announced".
export const showpieces: Record<string, { pricePaise: number; description: string }> = {
  "Movie night": { pricePaise: 100_00, description: "Three short films and one long one. Bring a blanket." },
  "Acoustic evening": { pricePaise: 150_00, description: "Unplugged sets from six campus bands." },
  "Garba night": { pricePaise: 200_00, description: "Live music until late. Sticks are provided." },
  "Stage play": { pricePaise: 120_00, description: "A comedy in two acts." },
  "Improv night": { pricePaise: 0, description: "You shout the ideas, we act them out." },
  "Open mic": { pricePaise: 0, description: "Songs, poems and jokes. Sign up at the door." },
};
