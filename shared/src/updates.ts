import { z } from "zod";

// One thing a person should know about, already put into words.
const updateSchema = z.object({
  id: z.number().int(), // counts up, so a higher one is newer
  at: z.string(),
  title: z.string(),
  text: z.string().nullable(), // the reason, the time, ...
  to: z.string().nullable(), // the page to open, if there is one for this person
});
export type Update = z.infer<typeof updateSchema>;

export const updatesSchema = z.object({
  seen: z.number().int(), // everything up to this one was already seen
  updates: z.array(updateSchema), // newest first
});
export type Updates = z.infer<typeof updatesSchema>;

export const seenSchema = z.object({ upTo: z.number().int().min(0) });
