import { z } from "zod";
import { LIMITS, optionalText, textUpTo } from "./limits";

// For the whole fest, or for the people of one event.
export const newAnnouncementSchema = z
  .object({
    eventId: z.uuid().nullable(),
    roleIds: z.array(z.uuid()).max(100), // empty means everyone. Not for an event: there it is everyone with a pass
    title: textUpTo(LIMITS.announcementTitle, "The title").min(1, "Write a title"),
    text: optionalText(LIMITS.announcementText, "The message"),
    rings: z.boolean(), // also in the bell, not only on the home page
  })
  .refine(({ eventId, roleIds }) => !eventId || roleIds.length === 0, "An event announcement goes to everyone with a pass");
export type NewAnnouncement = z.input<typeof newAnnouncementSchema>;

const announcementSchema = z.object({
  id: z.uuid(),
  at: z.string(),
  title: z.string(),
  text: z.string().nullable(),
  from: z.string(), // the event, or the fest team
  audience: z.string().nullable(), // who gets it, only for the people who can remove it
  rings: z.boolean(),
});
export type Announcement = z.infer<typeof announcementSchema>;
export const announcementsSchema = z.array(announcementSchema); // newest first
