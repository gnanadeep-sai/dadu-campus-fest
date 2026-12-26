import { istTime } from "@fest/shared";
import { bookings, type venues } from "./schema";

type Venue = typeof venues.$inferSelect;
type NewBooking = typeof bookings.$inferInsert;

const HOUR = 60 * 60 * 1000;

interface Activity {
  club: string;
  purpose: string;
  hours: number;
  needs?: string;
}

// The big shows: a day (0 is the first day of the fest), an hour, and the size of the crowd.
const shows: (Activity & { venue: string; day: number; hour: number; headcount: number })[] = [
  { venue: "Open Air Theatre", day: 0, hour: 20, hours: 5, club: "Music Club", purpose: "New Year concert", headcount: 1800, needs: "Stage lights, sound system" },
  { venue: "Open Air Theatre", day: 1, hour: 18, hours: 4, club: "Dance Club", purpose: "Street dance battle", headcount: 1200 },
  { venue: "Open Air Theatre", day: 2, hour: 19, hours: 4, club: "Drama Club", purpose: "Open air play", headcount: 900, needs: "8 cordless microphones" },
  { venue: "Open Air Theatre", day: 3, hour: 19, hours: 6, club: "Music Club", purpose: "Closing night", headcount: 2000, needs: "Stage lights, sound system" },
  { venue: "Main Auditorium", day: 1, hour: 10, hours: 3, club: "Quiz Club", purpose: "Quiz final", headcount: 400, needs: "Projector, buzzers" },
  { venue: "Main Auditorium", day: 1, hour: 17, hours: 4, club: "Music Club", purpose: "Battle of the bands", headcount: 750 },
  { venue: "Main Auditorium", day: 2, hour: 11, hours: 3, club: "Debate Club", purpose: "Debate final", headcount: 300 },
  { venue: "Main Auditorium", day: 2, hour: 16, hours: 5, club: "Film Club", purpose: "Short film festival", headcount: 600, needs: "Projector" },
  { venue: "Main Auditorium", day: 3, hour: 14, hours: 3, club: "Drama Club", purpose: "One-act plays", headcount: 700 },
];

// Smaller things that fill the other rooms.
const activities: Activity[] = [
  { club: "Coding Club", purpose: "Coding contest", hours: 4, needs: "Extension boards" },
  { club: "Art Club", purpose: "Live sketching", hours: 3 },
  { club: "Robotics Club", purpose: "Robot workshop", hours: 3, needs: "Projector, 10 extension boards" },
  { club: "Literary Club", purpose: "Poetry evening", hours: 2, needs: "Microphone" },
  { club: "Quiz Club", purpose: "Quiz prelims", hours: 2, needs: "Projector" },
  { club: "Photography Club", purpose: "Photo exhibition", hours: 6 },
  { club: "Dance Club", purpose: "Dance practice", hours: 2 },
  { club: "Astronomy Club", purpose: "Star gazing talk", hours: 2, needs: "Projector" },
  { club: "Drama Club", purpose: "Rehearsal", hours: 3 },
  { club: "Debate Club", purpose: "Debate prelims", hours: 3 },
  { club: "Film Club", purpose: "Film making workshop", hours: 3, needs: "Projector" },
];

interface Setup {
  venues: Venue[];
  clubs: Map<string, string>; // name to id
  deciderId: string;
  opens: Date;
  closes: Date;
}

// Makes the same list every time, so it does not depend on luck. Times follow the booking hours.
export function sampleBookings({ venues, clubs, deciderId, opens, closes }: Setup): NewBooking[] {
  const firstDay = new Date(opens.getTime() + 5.5 * HOUR).toISOString().slice(0, 10);
  const at = (day: number, hour: number) => istTime(firstDay).getTime() + (day * 24 + hour) * HOUR;
  const days = Math.ceil((closes.getTime() - at(0, 0)) / (24 * HOUR));
  const list: NewBooking[] = [];

  function add(
    venue: Venue,
    { club, purpose, hours, needs }: Activity,
    start: number,
    headcount: number,
    status: "approved" | "pending" | "rejected",
  ) {
    const end = start + hours * HOUR;
    const requestedBy = clubs.get(club);
    if (!requestedBy || start < opens.getTime() || end > closes.getTime()) return;
    list.push({
      venueId: venue.id,
      requestedBy,
      purpose,
      headcount: Math.min(headcount, venue.capacity),
      requirements: needs ?? null,
      startsAt: new Date(start),
      endsAt: new Date(end),
      status,
      ...(status !== "pending" && { decidedBy: deciderId, decidedAt: new Date() }),
      ...(status === "rejected" && { rejectionReason: "The room is being set up at that time" }),
    });
  }

  for (const show of shows) {
    const venue = venues.find(({ name }) => name === show.venue);
    if (venue) add(venue, show, at(show.day, show.hour), show.headcount, "approved");
  }

  const smallVenues = venues.filter(({ name }) => !shows.some(({ venue }) => venue === name));
  smallVenues.forEach((venue, v) => {
    for (let day = 0; day < days; day++) {
      if ((v + day) % 4 === 0) continue; // some rooms stay free for a day
      let hour = 9 + ((v * 2 + day) % 4);
      for (let slot = 0; slot < 2; slot++) {
        const activity = activities[(v * 3 + day * 5 + slot * 4) % activities.length];
        if (!activity) continue;
        const pick = (v + day * 2 + slot) % 7;
        const status = pick === 3 || pick === 5 ? "pending" : pick === 6 ? "rejected" : "approved";
        const headcount = Math.round(venue.capacity * (0.5 + ((v + slot) % 5) / 10));
        add(venue, activity, at(day, hour), headcount, status);
        hour += activity.hours + 1 + ((v + slot) % 3); // the next one never overlaps
      }
    }
  });

  // One request that clashes with the battle of the bands, to show the warning.
  const auditorium = venues.find(({ name }) => name === "Main Auditorium");
  if (auditorium) {
    add(auditorium, { club: "Film Club", purpose: "Film screening", hours: 3, needs: "Projector" }, at(1, 19), 300, "pending");
  }
  return list;
}
