import { z } from "zod";

// The most characters each text can have. The server refuses longer ones, and the pages stop typing
// there, so both always agree.
export const LIMITS = {
  eventName: 60,
  eventDescription: 500,
  guestName: 60,
  guestReason: 500,
  workLink: 300,
  guestRequirements: 300,
  displayName: 40,
  venueName: 40,
  roleName: 30,
  requirements: 300, // of a room request
  rejectionReason: 200,
  approvalNote: 200,
  blockReason: 60,
  announcementTitle: 80,
  announcementText: 500,
  paymentNote: 60, // what the buyer writes
  saleNote: 120, // what the stall writes for itself
  phone: 20,
  email: 100,
  search: 100,
} as const;

// Spaces at the ends do not count.
export const textUpTo = (most: number, what: string) => z.string().trim().max(most, `${what} can have at most ${most} characters`);

// Text that may be left empty is stored as null.
export const optionalText = (most: number, what: string) => textUpTo(most, what).transform((text) => text || null);

// Which page of a list, from the address. Anything odd means the first page.
export const pageNumber = z.coerce.number().int().min(1).max(100_000).catch(1);
