import { sql } from "drizzle-orm";
import { venues } from "./schema";

// For the few places where a deleted room can still be chosen or waited for.
export const venueName = sql<string>`${venues.name} || case when ${venues.deletedAt} is null then '' else ' (deleted)' end`;
