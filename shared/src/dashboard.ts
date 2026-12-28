import { z } from "zod";

const count = z.number().int();
const paise = z.number().int();

// What an admin sees at a glance. "Today" is the day in India.
export const dashboardSchema = z.object({
  at: z.string(), // when these numbers were read
  approvals: z.object({
    waiting: count,
    oldest: z.array(z.object({ id: z.uuid(), purpose: z.string(), requestedBy: z.string(), headcount: count, askedAt: z.string() })),
  }),
  bookings: z.object({
    approved: count, // for now or later
    rooms: count,
    roomsInUse: count,
    next: z.array(z.object({ id: z.uuid(), purpose: z.string(), venue: z.string(), startsAt: z.string(), endsAt: z.string() })),
  }),
  // Refunds are already taken off.
  sales: z.object({
    todayPaise: paise,
    totalPaise: paise,
    couponsPaise: paise, // all coupons ever bought
    topStalls: z.array(z.object({ id: z.uuid(), name: z.string(), totalPaise: paise })),
  }),
  guests: z.object({
    waiting: count, // for an admin to decide
    approved: count, // whether they have arrived or not
    arrived: count,
    attendeesInside: count, // by their last scan at the main gate
  }),
  footfall: z.object({
    today: count,
    total: count,
    events: z.array(
      z.object({ id: z.uuid(), name: z.string(), venue: z.string(), startsAt: z.string(), endsAt: z.string(), admitted: count, expected: count }), // people, not passes
    ),
  }),
});
export type Dashboard = z.infer<typeof dashboardSchema>;
