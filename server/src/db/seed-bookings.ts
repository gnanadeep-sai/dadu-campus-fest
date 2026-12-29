import { istTime } from "@fest/shared";
import { bookings, type flexibleChoices, type flexibleRequests, type venues } from "./schema";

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

// Smaller things that fill the other rooms. Each happens several times, with another topic each time.
const activities: (Activity & { topics: string[] })[] = [
  { club: "Coding Club", purpose: "Coding contest", hours: 4, needs: "Extension boards", topics: ["Warm-up", "Graphs", "Strings", "Greedy", "Puzzles", "Geometry", "Pairs", "Speed", "Finals"] },
  { club: "Art Club", purpose: "Live sketching", hours: 3, topics: ["Portraits", "Campus views", "Hands", "Ink", "Charcoal", "Animals", "Comics", "Still life", "Movement"] },
  { club: "Robotics Club", purpose: "Robot workshop", hours: 3, needs: "Projector, 10 extension boards", topics: ["Line followers", "Arms", "Drones", "Sensors", "Balancing", "Maze solvers", "Soldering", "Motors", "Remote control"] },
  { club: "Literary Club", purpose: "Poetry evening", hours: 2, needs: "Microphone", topics: ["Hindi", "Telugu", "English", "Urdu", "Haiku", "Limericks", "Love letters", "Protest", "Open mic"] },
  { club: "Quiz Club", purpose: "Quiz prelims", hours: 2, needs: "Projector", topics: ["Sports", "Music", "Science", "Films", "History", "Business", "Food", "Books", "Travel"] },
  { club: "Photography Club", purpose: "Photo exhibition", hours: 6, topics: ["Monsoon", "Street life", "Hostel nights", "Wildlife", "Black and white", "Faces", "Festivals", "Hyderabad", "Mountains"] },
  { club: "Dance Club", purpose: "Dance practice", hours: 2, topics: ["Group A", "Group B", "Group C", "Duets", "Solos", "Hip-hop", "Classical", "Bhangra", "Stage run"] },
  { club: "Astronomy Club", purpose: "Star gazing talk", hours: 2, needs: "Projector", topics: ["Winter sky", "Planets", "Moon", "Black holes", "Telescopes", "Meteors", "Galaxies", "Space missions", "Eclipses"] },
  { club: "Drama Club", purpose: "Rehearsal", hours: 3, topics: ["Act 1", "Act 2", "Act 3", "Lights", "Sound", "Costumes", "Street play", "Mime", "Full run"] },
  { club: "Debate Club", purpose: "Debate prelims", hours: 3, topics: ["Room 1", "Room 2", "Room 3", "Room 4", "Round 2", "Round 3", "Round 4", "Quarter-finals", "Semi-finals"] },
  { club: "Film Club", purpose: "Film making workshop", hours: 3, needs: "Projector", topics: ["Camera", "Editing", "Sound", "Lighting", "Scripts", "Acting", "Colour", "Phones", "Animation"] },
];

// "Coding contest: Graphs". After the last topic it starts again as "Coding contest: Graphs 2".
function topicName({ purpose, topics }: { purpose: string; topics: string[] }, held: number) {
  const round = Math.floor(held / topics.length) + 1;
  return `${purpose}: ${topics[held % topics.length]}${round > 1 ? ` ${round}` : ""}`;
}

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
    status: "approved" | "rejected",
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
      decidedBy: deciderId,
      decidedAt: new Date(),
      ...(status === "rejected" && { rejectionReason: "The room is being set up at that time" }),
    });
  }

  for (const show of shows) {
    const venue = venues.find(({ name }) => name === show.venue);
    if (venue) add(venue, show, at(show.day, show.hour), show.headcount, "approved");
  }

  const timesHeld = new Map<string, number>();
  const smallVenues = venues.filter(({ name }) => !shows.some(({ venue }) => venue === name));
  smallVenues.forEach((venue, v) => {
    for (let day = 0; day < days; day++) {
      if ((v + day) % 4 === 0) continue; // some rooms stay free for a day
      let hour = 9 + ((v * 2 + day) % 4);
      for (let slot = 0; slot < 2; slot++) {
        const activity = activities[(v * 3 + day * 5 + slot * 4) % activities.length];
        if (!activity) continue;
        const pick = (v + day * 2 + slot) % 7;
        const headcount = Math.round(venue.capacity * (0.5 + ((v + slot) % 5) / 10));
        if (pick !== 3 && pick !== 5) {
          const held = timesHeld.get(activity.purpose) ?? 0;
          timesHeld.set(activity.purpose, held + 1);
          add(venue, { ...activity, purpose: topicName(activity, held) }, at(day, hour), headcount, pick === 6 ? "rejected" : "approved");
        }
        hour += activity.hours + 1 + ((v + slot) % 3); // the next one never overlaps
      }
    }
  });

  return list;
}

// Flexible requests that wait for the allotment. Many want the big rooms on the same evenings.
interface FlexibleSample {
  club: string;
  purpose: string;
  headcount: number;
  hours: [least: number, most: number];
  day: number;
  between: [from: number, to: number]; // hours of that day; more than 24 is the next day
  rooms?: [name: string, hour?: number][];
  onlyThese?: true;
  needs?: string;
}
const flexibleSamples: FlexibleSample[] = [
  { club: "Dance Club", purpose: "Group dance finals", headcount: 700, hours: [2, 4], day: 2, between: [8, 16], rooms: [["Main Auditorium", 9]], onlyThese: true },
  { club: "Music Club", purpose: "Acoustic evening", headcount: 550, hours: [2, 3], day: 2, between: [8, 23], rooms: [["Main Auditorium", 14], ["Indoor Sports Hall"]] },
  { club: "Drama Club", purpose: "Stage play", headcount: 600, hours: [2, 3], day: 3, between: [9, 20], rooms: [["Main Auditorium", 11], ["Main Auditorium"]] },
  { club: "Quiz Club", purpose: "Mega quiz", headcount: 500, hours: [2, 3], day: 3, between: [9, 14], rooms: [["Main Auditorium"]], needs: "Projector, buzzers" },
  { club: "Film Club", purpose: "Movie night", headcount: 400, hours: [3, 4], day: 1, between: [18, 28], rooms: [["Exhibition Hall", 20], ["Main Auditorium"]], needs: "Projector" },
  { club: "Robotics Club", purpose: "Robot wars", headcount: 450, hours: [3, 6], day: 1, between: [12, 22], rooms: [["Indoor Sports Hall", 14], ["Exhibition Hall"]], onlyThese: true },
  { club: "Photography Club", purpose: "Photo walk exhibition", headcount: 400, hours: [4, 8], day: 1, between: [9, 20], rooms: [["Exhibition Hall"]], onlyThese: true },
  { club: "Art Club", purpose: "Live mural", headcount: 350, hours: [4, 8], day: 1, between: [9, 21], rooms: [["Exhibition Hall", 10], ["Indoor Sports Hall"]] },
  { club: "Coding Club", purpose: "Hackathon kickoff", headcount: 250, hours: [1, 2], day: 1, between: [9, 13], rooms: [["F101"], ["F102"]] },
  { club: "Coding Club", purpose: "Hackathon demos", headcount: 250, hours: [2, 4], day: 3, between: [10, 18], rooms: [["F101", 14]] },
  { club: "Debate Club", purpose: "Parliamentary debate", headcount: 140, hours: [2, 3], day: 2, between: [9, 18], rooms: [["Seminar Hall A", 10], ["Seminar Hall B", 10]] },
  { club: "Literary Club", purpose: "Slam poetry", headcount: 130, hours: [1.5, 3], day: 2, between: [15, 22], rooms: [["Seminar Hall A", 18]], needs: "Microphone" },
  { club: "Astronomy Club", purpose: "Night sky show", headcount: 150, hours: [2, 3], day: 2, between: [18, 26], rooms: [["Seminar Hall A", 20], ["Seminar Hall B"]], needs: "Projector" },
  { club: "Music Club", purpose: "Unplugged sessions", headcount: 30, hours: [1, 2], day: 1, between: [16, 21], rooms: [["Music Room", 18]], onlyThese: true },
  { club: "Drama Club", purpose: "Mime workshop", headcount: 50, hours: [1.5, 3], day: 1, between: [10, 17], rooms: [["Dance Studio"]] },
  { club: "Dance Club", purpose: "Salsa workshop", headcount: 55, hours: [1, 2], day: 1, between: [15, 20], rooms: [["Dance Studio", 17]], onlyThese: true },
  { club: "Art Club", purpose: "Pottery basics", headcount: 40, hours: [2, 3], day: 3, between: [9, 15], rooms: [["Art Studio", 10]] },
  { club: "Quiz Club", purpose: "Pop culture quiz", headcount: 110, hours: [1.5, 2.5], day: 1, between: [14, 20] },
  // A second round, for trying the allotment again after the first one was approved.
  { club: "Drama Club", purpose: "Improv night", headcount: 140, hours: [2, 3], day: 1, between: [17, 24], rooms: [["Seminar Hall A", 19], ["Seminar Hall B", 19]] },
  { club: "Debate Club", purpose: "Model UN opening", headcount: 280, hours: [2, 3], day: 2, between: [9, 15], rooms: [["F101", 10], ["F102", 10]], needs: "Projector, 4 microphones" },
  { club: "Debate Club", purpose: "Model UN closing", headcount: 280, hours: [1.5, 3], day: 3, between: [14, 21], rooms: [["F101", 16], ["F102"]] },
  { club: "Film Club", purpose: "Documentary screening", headcount: 280, hours: [2, 3], day: 2, between: [10, 18], rooms: [["F101", 10], ["G101"]], needs: "Projector" },
  { club: "Coding Club", purpose: "AI workshop", headcount: 260, hours: [2, 4], day: 2, between: [9, 17], rooms: [["F102", 10], ["F101"]], needs: "Projector, extension boards" },
  { club: "Robotics Club", purpose: "Drone race", headcount: 500, hours: [2, 4], day: 2, between: [9, 20], rooms: [["Indoor Sports Hall", 15]], onlyThese: true },
  { club: "Dance Club", purpose: "Garba night", headcount: 550, hours: [3, 5], day: 2, between: [16, 26], rooms: [["Indoor Sports Hall", 18]], onlyThese: true },
  { club: "Quiz Club", purpose: "Escape room", headcount: 40, hours: [3, 6], day: 3, between: [9, 21], rooms: [["Conference Room"]] },
  { club: "Literary Club", purpose: "Book swap", headcount: 40, hours: [2, 5], day: 3, between: [10, 18], rooms: [["Conference Room", 10], ["Art Studio"]] },
  { club: "Literary Club", purpose: "Storytelling circle", headcount: 35, hours: [1, 2], day: 2, between: [16, 21], rooms: [["Conference Room", 18]] },
  { club: "Art Club", purpose: "Origami workshop", headcount: 40, hours: [1.5, 2], day: 2, between: [9, 15], rooms: [["Art Studio", 11]], onlyThese: true },
  { club: "Photography Club", purpose: "Portrait studio", headcount: 40, hours: [2, 5], day: 2, between: [9, 18], rooms: [["Art Studio", 10]] },
  { club: "Photography Club", purpose: "Photo awards", headcount: 450, hours: [2, 3], day: 3, between: [15, 22], rooms: [["Exhibition Hall", 18], ["Main Auditorium"]], needs: "Projector" },
  { club: "Film Club", purpose: "Film awards", headcount: 480, hours: [2, 3], day: 3, between: [16, 22], rooms: [["Exhibition Hall", 18]], needs: "Projector" },
  { club: "Music Club", purpose: "Open mic", headcount: 30, hours: [2, 4], day: 2, between: [16, 23], rooms: [["Music Room", 19]] },
  { club: "Music Club", purpose: "Guitar clinic", headcount: 25, hours: [1, 2], day: 2, between: [17, 21], rooms: [["Music Room", 19], ["Music Room"]], onlyThese: true },
  { club: "Dance Club", purpose: "Hip hop workshop", headcount: 55, hours: [1.5, 2], day: 3, between: [9, 16], rooms: [["Dance Studio", 11]] },
  { club: "Astronomy Club", purpose: "Telescope making", headcount: 50, hours: [2, 3], day: 3, between: [9, 17], rooms: [["F107"], ["F108"]] },
];

export function sampleRequests({ venues, clubs, opens, closes }: Omit<Setup, "deciderId">) {
  const firstDay = new Date(opens.getTime() + 5.5 * HOUR).toISOString().slice(0, 10);
  const at = (day: number, hour: number) => new Date(istTime(firstDay).getTime() + (day * 24 + hour) * HOUR);
  const requests: (typeof flexibleRequests.$inferInsert & { id: string })[] = [];
  const choices: (typeof flexibleChoices.$inferInsert)[] = [];
  flexibleSamples.forEach(({ club, purpose, headcount, hours, day, between, rooms = [], onlyThese, needs }, i) => {
    const requestedBy = clubs.get(club);
    const earliestStart = at(day, between[0]);
    const latestEnd = at(day, between[1]);
    if (!requestedBy || earliestStart < opens || latestEnd > closes) return;
    const id = crypto.randomUUID();
    requests.push({
      id,
      eventId: crypto.randomUUID(),
      requestedBy,
      purpose,
      headcount,
      requirements: needs ?? null,
      minMinutes: hours[0] * 60,
      maxMinutes: hours[1] * 60,
      earliestStart,
      latestEnd,
      anyRoom: !onlyThese,
      createdAt: new Date(Date.now() + i), // keeps this order
    });
    rooms.forEach(([name, hour], rank) => {
      const venue = venues.find((one) => one.name === name);
      if (venue) choices.push({ requestId: id, rank, venueId: venue.id, startsAt: hour === undefined ? null : at(day, hour) });
    });
  });
  return { requests, choices };
}
