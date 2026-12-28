# Flexible room booking

Clubs often do not need one exact slot. Instead of rejecting a clash, collect what each club can
accept and allot rooms to everyone together.

Code: `server/src/modules/allotment/` (`allot.ts` is the algorithm and knows nothing about the database),
`RequestForm.tsx` for clubs and `AllotTab.tsx` for coordinators.

## What a club fills in
- Which of the club's events it is for, headcount, minimum and maximum duration
- Earliest start and latest end
- Optional: up to 3 ranked rows, each a room with a start time or "any time". Every row must fit the cutoffs.
- Whether any other room that is big enough is fine

An admin chooses between this and normal requests for the whole fest (decided 2026-12-28); this is the default. A club that needs one exact slot gives equal
durations, cutoffs that match it, one room, and no other room. Requests from the older form for one exact
time can still be decided, and take part in the allotment as requests with no slack.

## What the coordinator decides first
1. **Review.** Reject requests, set the room, start or duration of a request by hand (any mix), or mark it as a priority. Requests that are left alone take part too.
2. **Priority.** Every request touched in step 1 has a number, and several can share one. 1 is the highest.
3. **Allot.** The algorithm fits everyone else around these decisions.

- What is set by hand is never changed. It has to be something the club said it accepts, and it is refused
  at once if it clashes with a booking, a block or another request with a set room and start.
- A request with both room and start set is settled: it is placed before everything else.
- The club's preferences still count for whatever is left open: with only the room set, its preferred times in that room are tried first.
- Clubs cannot see their priority.
- Exact requests have no number, because approving one already books it.

## Building one plan
The levels go one after the other: settled, priority 1, 2, ..., then everyone else. A request can be moved to
help one of a lower level, but never to a worse preference.

Time moves in steps of 30 minutes. Approved bookings and blocked times are taken and never move.
Every club's first request goes before anyone's second.

1. **Place** each request, in order, at its minimum duration: ranked rows first, then any big enough room if allowed.
2. **Make room** for requests left out. Placed requests may move, in a chain, to other times and rooms
   their club accepts. If a chain fails it is undone, so no placed club loses its place.
3. **Extend** bookings by 30 minutes in turn, up to the maximum, the latest end or the next booking.

Priority numbers close up when requests leave the list: once a number is higher than the list is long, they
become 1, 2, ... in the same order (`closeGaps` in `requests.ts`).

## Choosing the best plan
Build many plans from slightly shuffled orders and keep the one with the best score. Compare in this sequence:

1. for each priority level from the top: most requests placed, then the best preferences for the level as a whole
2. most requests placed
3. better choices for clubs earlier in the order
4. most extra time

This finds a very good plan, not a guaranteed best one: the exact problem is too large to search fully.

- **Default goal:** fit the most clubs. A switch lets the coordinator respect the order instead, so that
  a club earlier in the order never loses out to help a later one.
- **Orders:** first come first served, largest headcount, fewest options or random. Arranging by hand is not built.
- **Time limit:** 7 seconds, or earlier if every club has its first choice and its maximum time.
- **Speed:** list each request's possible slots once, and keep each room's half hours in a `Uint8Array`.
- **Other people are not held up:** pause after each plan (`setImmediate`), so the server keeps answering.

## What the coordinator sees
1. While it runs: text with the real progress, such as "Tried 140 plans · 41 of 45 clubs placed".
2. A draft: who got which room and time, who was not placed and why. Nothing is saved yet.
3. They can look at it as a list or by room. The room view is the timeline of the Venues page, with only the
   rooms that get a new booking: new ones in the accent colour, old ones grey, blocked times striped.
4. Clicking a new booking lets them move it, within what the club accepts and only to a free time. Changes stay
   in the page until the draft is approved, and searching again drops them (it asks first). A changed booking
   replaces what was set by hand before.
5. A request without a room can be placed the same way, for example after another booking was moved or left out.
6. They untick what they do not want and confirm. The server checks every booking again against what
   the club asked for, and saves all of them or none. If a room was taken in the meantime, nothing is saved and they get a new draft.

Nobody may approve their own request, so a coordinator's own requests need someone else to confirm them.

## Known trade-off
With "fit the most clubs", a club that lists only one slot has a better chance at that slot than a
flexible club, which can be moved elsewhere. It also risks getting nothing. The developer decided to
keep this default (2026-12-27). "Keep strictly to this order" largely removes the advantage.

## Measured
On made-up requests for 3.5 days, half an hour per step, on the developer's laptop (2026-12-27). This is
one made-up fest of each kind, so the numbers are an example, not an average.

| Fest | Requests | One plan | First come first served | Allotment |
|---|---|---|---|---|
| 50 rooms | 50 | 0.2 ms | 36 placed | 36 placed |
| 50 rooms, busy | 120 | 0.4 ms | 83 placed | 90 placed |
| 12 rooms, crowded | 120 | 1.2 ms | 75 placed | 89 placed |
| 50 rooms, any time | 120 | 9.5 ms | 85 placed | 88 placed |

Making room in chains gives most of the gain. Trying more plans mainly helps when the rooms run out.

**How long to search** (2026-12-27): 120 made-up fests, 30 of each kind, each search noted at several moments.
Extra clubs placed compared with a single plan, on average, with the 95% range:

| Fest | First come first served | One plan | after 1 s | after 3 s | after 7 s |
|---|---|---|---|---|---|
| 40 requests, 50 rooms | 39.1 | 39.6 | 0 | 0 | 0 |
| 120 requests, 50 rooms | 114.5 | 117.9 | 0 | 0 | 0 |
| 300 requests, 50 rooms | 272.6 | 292.6 | +0.2 ± 0.2 | +0.2 ± 0.2 | +0.2 ± 0.2 |
| 200 requests, 12 rooms | 154.2 | 190.6 | +1.6 ± 0.6 | +2.0 ± 0.6 | +2.4 ± 0.6 |

In the first two kinds, more plans still gave 1 to 4 more clubs their first preference.

The developer kept 7 seconds: rooms are allotted only once.

Priorities have a price. With the sample requests, one priority 2 event took a hall that another club needed,
and 80 were placed instead of the 82 found without priorities.

## Tests
The algorithm is a function without a database: requests in, plan out. Test that no bookings overlap,
that cutoffs, durations and room sizes hold, and that chains work. On the same made-up requests, compare
the number of clubs placed with plain first come first served.
