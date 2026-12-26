import { db, pool } from "./index";
import { venues } from "./schema";

const demoVenues: (typeof venues.$inferInsert)[] = [
  { name: "Main Auditorium", capacity: 800 },
  { name: "Open Air Theatre", capacity: 2000 },
  { name: "Seminar Hall A", capacity: 150 },
  { name: "Dance Studio", capacity: 60 },
];

// Safe to run repeatedly: existing names are left unchanged.
await db.insert(venues).values(demoVenues).onConflictDoNothing();
console.log("Seed complete");
await pool.end();
