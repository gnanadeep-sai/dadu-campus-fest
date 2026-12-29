import { sql } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { users } from "./schema";

// The name other people see. Someone who never signed in has only an email. Old records say so when
// the person was removed since.
export const personName = (person: { displayName: AnyPgColumn; email: AnyPgColumn; removedAt: AnyPgColumn } = users) =>
  sql<string>`(coalesce(${person.displayName}, ${person.email}) || case when ${person.removedAt} is null then '' else ' (removed)' end)`;
