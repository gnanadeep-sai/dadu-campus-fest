# Architecture

```mermaid
flowchart LR
  B[React client] -->|/api JSON| E[Express API]
  E -->|Drizzle| P[(PostgreSQL)]
```

In development Vite serves the client and forwards `/api` to Express. In production Vercel serves the built client and forwards `/api` to Express on Render, so the browser still sees one origin. See [deployment](deployment.md).

## Built so far

`venues`: id (uuid), name (unique ignoring case; also says where it is), capacity (check: > 0).

`roles`: id (uuid), name (unique ignoring case), built_in, and one on/off column per permission (`can_request_rooms`, ...). New roles start with none. Only `admin` may view the dashboard or manage users (check constraint). The five built-in roles are added by a migration, because the app needs them.

`users`: id (uuid), email (unique ignoring case), role_id (must exist in `roles`; a role in use cannot be deleted), google_id (unique), name (from Google), display_name (editable by the user on the profile page; later Google logins keep it), picture_url, created_at. Google details stay empty until the first login. No picture means the page shows the first letter of the display name.

`sessions`: token_hash (primary key), user_id, expires_at. The cookie holds a random code; the database keeps only its hash. Sessions last 7 days and end at once on logout.

## Planned schema

| Table | Key rules |
|---|---|
| bookings | end > start; approved bookings for a venue cannot overlap |
| events | one per booking; time and venue come from the booking |
| guests | unique event + email; invitation token stored hashed |
| passes | held by exactly one of a guest or a student; checked in once |
| audit_log | append-only |

## Roles and login

Login is with Google, so the app stores no passwords. The server checks Google's proof of identity, then creates its own session.

Role, decided in this order:
1. Email in the admin list (kept in `.env`): admin
2. Email added by an admin: any role except admin, as chosen
3. Email ending in exactly `@hyderabad.bits-pilani.ac.in`: student
4. Anyone else: refused

**Demo login** (`DEMO_LOGIN=on`, off by default) offers one shared account per role, `demo.<role>@example.com`, created on first use and reset at each login. The demo admin only sees and changes `@example.com` people, and nobody can move or remove the demo accounts. Switching it off ends every demo session.

One role per person. Admins add people by typing several emails or uploading a CSV of `mail,role`. The admin role cannot be given this way.

Default permissions (Y = on, o = admin can turn on, X = can never be given). Admin has everything and cannot be edited.

| Permission | Student | Attendee | Club | Vendor | Coordinator |
|---|---|---|---|---|---|
| Get event passes | Y | Y | Y | o | Y |
| Use wallet, buy coupons | Y | Y | Y | o | Y |
| Request a room | o | X | Y | X | o |
| Manage own events, invite guests | X | X | Y | X | o |
| Scan passes at the gate | o | X | Y | X | o |
| Redeem coupons | X | X | Y | Y | o |
| Approve bookings | o | o | o | o | Y |
| See dashboard | X | X | X | X | X |
| Manage users and permissions | X | X | X | X | X |

Coordinator is an ordinary role, like any an admin creates: it can be renamed or deleted. The other five are built in.

Nobody may approve or reject a booking they requested themselves, whatever their permissions. The update refuses it, and so does a check in PostgreSQL.

Admins may create more roles. PostgreSQL refuses the last two rows for every role except admin. The other X limits are in `isLocked` (`shared/src/roles.ts`): the server refuses them and the page greys them out, using the same function.

## Decisions

| Decision | Reason |
|---|---|
| Permissions as columns on `roles` | The set is small and fixed by our code; no extra table or join. Adding one needs a migration |
| One Express app, no microservices | One developer; simple to deploy and debug |
| Shared Zod schemas | Runtime validation and types come from one definition |
| Exclusion constraint for bookings | PostgreSQL rejects overlaps even when approvals arrive together |
| Server-side sessions, not JWTs | Logout and suspension take effect immediately |
| Deleting a pay code is what uses it up | Only one simultaneous scan can succeed |
| Balance and history are both stored | The balance can be checked and lowered in one step; the history explains it |

## Room booking

```
pending ──approve──> approved ──cancel──> cancelled
   ├────reject────> rejected (with a reason)
   └────cancel────> cancelled
```

- **No double booking.** `bookings_no_overlap` in PostgreSQL refuses two approved bookings with the same venue and overlapping times, even if two approvals arrive together. Bookings may touch: 10-12 and 12-2 are both fine. The rule is written by hand in the migrations (`0010`, extended in `0012`), because Drizzle cannot describe it.
- Every request goes through the flexible form (see below). Clubs could once ask for one exact time as well; rows in `bookings` with the status `pending` are left from then, and can still be decided.
- Several people may request the same time; approving one marks the others as clashing.
- Approving is one conditional update (still pending, not your own, not started), so each request is decided once. Decisions about the same venue wait for each other, which avoids deadlocks.
- The requester can cancel before the start. An admin can cancel only by blocking the room. Cancelling frees the time.
- **Booking hours.** `fest_settings` has one row with the start and end of the fest. An admin changes them on the Venues page (at most 14 days), and the server refuses requests outside them. Bookings that end up outside are kept, and the admin is told how many.
- **Blocked rooms.** An admin can close one or more rooms for a time, with a reason everyone can see. A block is a row in `bookings` with the status `blocked`, so `bookings_no_overlap` also keeps blocked times and approved bookings apart. If approved bookings are in the way, the server lists them and changes nothing. The admin can then agree to cancel exactly those, and their requesters see the reason. If another booking was approved in the meantime, the admin is asked again. A new block that overlaps old ones in the same room is merged with them into one, keeping every reason. Unblocking deletes the row.
- The Venues page is one timeline of the whole fest: venues go down, time goes sideways, in Indian time. Clicking a free time opens the request form for it. Everyone sees approved bookings. People who can request or approve also see that a time has been requested, but not by whom or why.
- It is built for about 50 rooms: one line each, with a search box. Pressing a room lists its bookings.
- Lists show at most 200 bookings, and open pages refresh every 30 seconds.

- **Flexible requests** (`flexible_requests`, `flexible_choices`) say what a club can accept instead of one exact slot. A coordinator allots rooms to all of them at once, see `flexible-booking.md`. A placed request becomes an approved row in `bookings`, so `bookings_no_overlap` still has the last word.

## Wallet

```
buy a coupon ──> balance goes up
Pay ──> QR with a one-time code ──> stall types the price and scans ──> balance goes down
                                                                    └─ refund ──> balance goes back up
```

The money is pretend. A coupon is any amount from ₹1 to ₹5,000, and a wallet holds at most ₹10,000. All amounts are whole paise.

| Table | Job |
|---|---|
| `wallets` | one balance per person, never below zero (check) |
| `wallet_transactions` | the history: one line per coupon, payment or refund. A trigger refuses changing or deleting lines |
| `pay_codes` | the current one-time code of each person, stored as a hash |

| Attack or accident | What stops it |
|---|---|
| Two stalls scan one QR together | Deleting the code uses it up, and PostgreSQL lets only one delete succeed |
| A screenshot used again later | The code is gone, and `pay_code_hash` is unique in the history for good |
| A made-up QR | The code is 12 random characters (about 59 bits), lasts 2 minutes and holds no price or name. Only people who may take payments can try one |
| Paying twice with the same money | The balance is checked and lowered in one update |
| Double click or lost reply | Each request has its own key; a repeat gets the first answer |
| Refunding twice | `refund_of` is unique |

- Every change is one transaction, so a failure leaves neither half a payment nor a used code.
- A stall can refund only its own payments, and nobody can take a payment from themselves.
- The stall types the price, so a wrong price is possible. The buyer sees the amount at once and the stall can refund it.
- The camera needs https or localhost. The code can also be typed.
- People with a wallet or payments cannot be deleted, like people with bookings.
- Clubs use the same Payments page at their events.

## Managing members
- Each email gets its own result, so valid ones are added even when others have mistakes.
- A person has one role, so adding someone who already has another role moves them.
- Removing a BITS person makes them a student again. Removing anyone else deletes their account, because only an admin can let them in. People with bookings cannot be deleted, only given another role, so the history keeps their name. Wallets need the same rule.
- The Members page lists everyone: admin, coordinator, vendor, club, added roles, attendee, student, then by name. PostgreSQL does the ordering and returns 50 people per page.
- Manage Members on the Roles page uses the same list component (`MemberList`), so both look and page the same way.
- Actions on several people follow the same rules as for one person, and report anyone who was not changed.
- Lists are saved in bulk inside one transaction, so 1000 people need a handful of queries and a failure halfway saves nobody.
- CSV upload (`mail,role`, up to 1000 people) follows the same rules, and reports bad lines by line number. If an email is listed with two different roles, neither line is used.
- Admins cannot be added or removed on the page. Students cannot be removed, only moved.
