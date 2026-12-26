import { db, pool } from "./index";
import { roles, users, venues } from "./schema";

const demoVenues: (typeof venues.$inferInsert)[] = [
  { name: "Main Auditorium", capacity: 800 },
  { name: "Open Air Theatre", capacity: 2000 },
  { name: "Seminar Hall A", capacity: 150 },
  { name: "Dance Studio", capacity: 60 },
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

// Safe to run repeatedly: existing venues and people are left unchanged.
await db.insert(venues).values(demoVenues).onConflictDoNothing();

const demoUsers = (await db.select({ id: roles.id, name: roles.name }).from(roles)).flatMap((role) =>
  (demoPeople[role.name.toLowerCase()] ?? []).map((name) => ({
    email: `${name.toLowerCase().replaceAll(" ", ".")}@example.com`,
    roleId: role.id,
    name,
    displayName: name,
  })),
);
const added = demoUsers.length
  ? await db.insert(users).values(demoUsers).onConflictDoNothing().returning({ id: users.id })
  : [];

console.log(`Seed complete: ${added.length} made-up people added`);
await pool.end();
