import { sql } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { users } from "./schema";

// The name other people see. Someone who never signed in has only an email.
export const personName = (person: { displayName: AnyPgColumn; email: AnyPgColumn } = users) =>
  sql<string>`coalesce(${person.displayName}, ${person.email})`;
