import { sql } from "drizzle-orm";
import { check, integer, pgTable, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";

export const venues = pgTable(
  "venues",
  {
    id: uuid().primaryKey().defaultRandom(),
    name: text().notNull(),
    capacity: integer().notNull(),
  },
  (t) => [
    uniqueIndex("venues_name_lower_unique").on(sql`lower(${t.name})`),
    check("venues_capacity_positive", sql`${t.capacity} > 0`),
  ],
);
