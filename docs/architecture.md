# Architecture

```mermaid
flowchart LR
  B[React client] -->|/api JSON| E[Express API]
  E -->|Drizzle| P[(PostgreSQL)]
```

In development Vite serves the client and forwards `/api` to Express. In production Vercel serves the built client and forwards `/api` to Express on Render, so the browser still sees one origin. See [deployment](deployment.md).

## People and roles in the database

`roles`: id (uuid), name (unique ignoring case), built_in, and one on/off column per permission (`can_request_rooms`, ...). New roles start with none. Only `admin` may view the dashboard or manage users (check constraint). The five built-in roles are added by a migration, because the app needs them.

`users`: id (uuid), email (unique ignoring case), role_id (must exist in `roles`; a role in use cannot be deleted), google_id (unique), name (from Google), display_name (empty until chosen, see below; later sign-ins keep it), picture_url, removed_at (see "Managing members"), updates_seen (see "Updates"), created_at. Google details stay empty until the first sign-in. After it, everyone except admins (who get their Google name) chooses a display name, once. Until then the server refuses everything else (`needsName`, checked in `requireLogin` and `requirePermission`). Names may repeat, so lists that act on people also show the email. Names have only letters (of any language) and spaces, so none can look like an email, which is how people without a name are shown. Someone who manages users can correct a name. No picture means the page shows the first letter of the display name.

`sessions`: token_hash (primary key), user_id, expires_at. The cookie holds a random code; the database keeps only its hash. Sessions last 7 days and end at once on signing out. A person can be signed in on several devices, and end all others from the profile page.

## The other tables

| Table | One row is | Key rules |
|---|---|---|
| `venues` | a room | name unique ignoring case (it also says where the room is), capacity above 0 |
| `events` | an event of a club | exists before it has a room |
| `event_helpers` | someone a club lets scan passes | for that event only |
| `bookings` | a room at a time, for an event, or blocked by an admin | end after start; approved and blocked times of one room never overlap |
| `flexible_requests`, `flexible_choices` | what a club can accept, and the rooms it would like | decided once |
| `fest_settings` | the booking settings | only one row |
| `wallets`, `wallet_transactions`, `stalls` | see "Wallet" | the balance is never below zero; history lines never change |
| `passes` | one pass of one person | scanned once |
| `guests` | a guest a club asks for | one row per email and event |
| `attendee_passes`, `gate_scans` | the gate QR of an attendee, and each scan | in and out take turns |
| `activity` | one line of the activity log | lines are only added |
| `announcements` | one announcement | rings the bell through its line in `activity` |

The code says "venue" where the app says "room": the table was named first, and renaming it would change nothing for anyone.

## Roles and signing in

Signing in is with Google, so the app stores no passwords. The server checks Google's proof of identity, then creates its own session.

Role, decided in this order:
1. Email in the admin list (kept in `.env`): admin
2. Email added by an admin: any role except admin, as chosen
3. Email ending in exactly `@hyderabad.bits-pilani.ac.in`: student
4. Anyone else: refused

**Demo accounts** (`DEMO_LOGIN=on`, off by default): one shared account per role, `demo.<role>@example.com`, created on first use and reset at each sign-in. The demo admin only sees and changes `@example.com` people, and nobody can move or remove the demo accounts. Switching it off ends every demo session.

One role per person. Admins add people by typing several emails or uploading a CSV of `mail,role`, with entry times for attendees. The admin role cannot be given this way.

Default permissions (Y = on, o = admin can turn on, X = can never be given). Admin has everything and cannot be edited.

| Permission | Student | Attendee | Club | Vendor | Coordinator | Security |
|---|---|---|---|---|---|---|
| Get event passes | Y | Y | Y | o | Y | o |
| Use wallet, buy coupons | Y | Y | Y | o | Y | o |
| Request a room | o | X | Y | X | o | o |
| Manage own events, ask for guests | X | X | Y | X | o | o |
| Take payments | X | X | Y | Y | o | o |
| Approve bookings | o | o | o | o | Y | o |
| Scan at the main gate | o | o | o | o | o | Y |
| See the main gate history | o | o | o | o | o | o |
| See dashboard | X | X | X | X | X | X |
| Manage users and permissions | X | X | X | X | X | X |

Coordinator and security are ordinary roles, like any an admin creates: they can be changed or deleted. The other five are built in.

Nobody may approve or reject a booking they requested themselves, whatever their permissions. The update refuses it, and so does a check in PostgreSQL.

Admins may create more roles. PostgreSQL refuses the last two rows for every role except admin. The other X limits are in `isLocked` (`shared/src/roles.ts`): the server refuses them and the page greys them out, using the same function.

## How a refusal travels

A function that can say no returns an `Outcome` (`server/src/outcome.ts`): either `ok`, or a status and a sentence for the person. Where something was already saved in the transaction, it throws `Refused` instead, because throwing is what makes PostgreSQL undo it. The routes send both the same way.

## Limits on requests

- `middleware/request-limit.ts` counts requests per minute in memory, and answers 429 above the limit: 300 for each person, on all their devices together, or 1,000 for each address of people who are not signed in.
- `in-turn.ts` lets requests for passes of one event wait in a line without holding a database connection. Before, a rush for one event used all 10 connections and everybody else waited too. The locks in PostgreSQL still protect the data.
- The security headers of the page are in `vercel.json`, those of the API in `app.ts`. A new outside address (a script, picture or font) must be added to `Content-Security-Policy`, or the browser blocks it.

## Decisions

| Decision | Reason |
|---|---|
| Permissions as columns on `roles` | The set is small and fixed by our code; no extra table or join. Adding one needs a migration |
| One Express app, no microservices | One developer; simple to deploy and debug |
| Shared Zod schemas | Runtime validation and types come from one definition |
| Text limits in one list (`shared/src/limits.ts`) | The server refuses longer text and the page stops typing at the same number |
| Exclusion constraint for bookings | PostgreSQL rejects overlaps even when approvals arrive together |
| Server-side sessions, not JWTs | Signing out, a changed role and a removal take effect at the next request |
| The buyer scans the stall, not the other way round | Only the buyer can move their money, and the stall's code needs no protection |
| Balance and history are both stored | The balance can be checked and lowered in one step; the history explains it |

## Room booking

```
pending ──approve──> approved ──cancel──> cancelled
   ├────reject────> rejected (with a reason)
   └────cancel────> cancelled
```

- **No double booking.** `bookings_no_overlap` in PostgreSQL refuses two approved bookings with the same room and overlapping times, even if two approvals arrive together. Bookings may touch: 10-12 and 12-2 are both fine. The rule is written by hand in the migrations (`0010`, extended in `0012`), because Drizzle cannot describe it.
- **Two kinds of request, one at a time.** An admin chooses for the whole fest: flexible (see below) or normal, which is one exact room and time saved in `bookings` as `pending`. Switching is refused while any request can still be decided, so coordinators never have both kinds at once.
- **Stopping requests.** An admin can stop new requests at any time. Waiting ones can still be decided.
- Both settings are in the one row of `fest_settings`. Saving a request locks that row with `FOR SHARE` and changing a setting with `FOR UPDATE`, so a request can never slip in while an admin switches or stops.
- A normal request is refused at once if the room is too small, or already booked or blocked. This only saves work; the rule that counts is still `bookings_no_overlap`.
- **Rooms** are added and changed by admins, also from a CSV of `name,capacity`, where each line succeeds or fails on its own. Making a room smaller keeps its bookings and says how many no longer fit; a CSV refuses such a line instead.
- **Deleting a room** (an admin, in the edit popup) sets `venues.deleted_at`, so past bookings keep pointing to it, and frees the name. The question first shows what goes with it (`GET /api/venues/:id/uses`): bookings, passes for their events, waiting and flexible requests, and blocked times. The admin agrees to exactly the bookings and requests on that list; if there are others by then, nothing changes and the list is shown again. Then bookings are cancelled, requests rejected, and their clubs are told. Everything that books a room locks its row, so no request can slip in meanwhile. Flexible requests that named the room stay, and show it as "(deleted)". Adding the name again makes a new room.
- Several people may request the same time; approving one marks the others as clashing.
- Approving is one conditional update (still pending, not your own, not started), so each request is decided once. Decisions about the same room wait for each other, which avoids deadlocks.
- **A note with an approval** is optional (`bookings.approval_note`): "Approve with note" for a normal request, or in the popup of a booking in the draft. The club reads it in the bell, in its requests and on its event page. People with a pass never get it.
- The requester can cancel before the start. Cancelling frees the time.
- **Changing an approved booking.** Anyone who approves bookings can move or delete one of somebody else, before it starts. A move has to fit what the club asked for (`fitsWishes`, the same check as in the allotment), so a normal booking, which asked for one exact room and time, can only be deleted. Moving locks both rooms, in the usual order. Deleting needs a reason and keeps the row as cancelled; the event stays and can ask for a room again. The club and everyone with a pass hear about both.
- **Booking hours.** `fest_settings` has one row with the start and end of the fest. The sign-in page shows these dates and counts down to the start, so `GET /api/fest-dates` gives only them, without signing in. An admin changes them under "Booking settings" on the calendar (at most 14 days), and the server refuses requests outside them. Bookings that end up outside are kept, and the admin is told how many.
- **Blocked rooms.** An admin can close one or more rooms for a time, with a reason everyone can see. A block is a row in `bookings` with the status `blocked`, so `bookings_no_overlap` also keeps blocked times and approved bookings apart. If approved bookings are in the way, the server lists them and changes nothing. The admin can then agree to cancel exactly those, and their requesters see the reason. If another booking was approved in the meantime, the admin is asked again. A new block that overlaps old ones in the same room is merged with them into one, keeping every reason. Unblocking deletes the row.
- The calendar (`/venues`) is one timeline of the whole fest: rooms go down, time goes sideways, in Indian time. Clicking a free time opens the request form for it. Only people who can request or approve rooms see it (their decision, 2026-12-30), and the server refuses the others. It also shows that a time has been requested, but not by whom or why. Everyone else reads the room of an event in the schedule.
- It is built for about 50 rooms: one line each, with a search box. Pressing a room lists its bookings.
- Lists show at most 200 bookings, and open pages refresh every 30 seconds.
- **Flexible requests** (`flexible_requests`, `flexible_choices`) say what a club can accept instead of one exact slot. A coordinator allots rooms to all of them at once, see `flexible-booking.md`. A placed request becomes an approved row in `bookings`, so `bookings_no_overlap` still has the last word.

## Wallet

```
buy a coupon ──> balance goes up
Pay ──> scan the stall's QR or type its 4 digits ──> type the price, hold to pay ──> balance goes down
                                                                                 └─ refund ──> balance goes back up
```

The money is pretend. A coupon is any amount from ₹1 to ₹5,000, and a wallet holds at most ₹10,000. All amounts are whole paise.

| Table | Job |
|---|---|
| `wallets` | one balance per person, never below zero (check) |
| `wallet_transactions` | the history: one line per coupon, payment or refund. A trigger refuses changing or deleting lines |
| `stalls` | the permanent 4-digit code of each person who takes payments, made when they first open Sales |

| Attack or accident | What stops it |
|---|---|
| A guessed or copied stall code | It only says whom to pay. It cannot take money from anyone |
| A stall charging too much | A stall cannot charge. The buyer types the price and holds the button |
| A wrong code, or another QR stuck over the stall's | The stall's name is shown before paying, and only people who may take payments have a code |
| A fake or old "Paid" screenshot | The stall trusts its own list. It updates every 2 seconds and shows the same payment number as the buyer's screen |
| Paying twice with the same money | The wallet row is locked while its balance is checked and lowered |
| Double click or lost reply | Each request has its own key; a repeat gets the first answer |
| Refunding twice | `refund_of` is unique |

- Every change is one transaction, so a failure leaves no half payment.
- **Stopping payments:** whoever has a stall can stop new payments and start them again (`stalls.open`). Refunds still work, and the code stays the same.
- **The stall list:** the Stalls tab in the wallet shows every stall by name, open ones first. Pressing an open one goes straight to the price, without the QR or code. Closed ones cannot be pressed. Admins are left out, and a stall appears once it has a code, so after its owner first opens Sales. It shows no items or prices.
- A stall can refund only its own payments, and nobody can pay themselves.
- The buyer types the price, so a wrong price is possible. The stall sees the amount before handing anything over, and can refund it.
- The camera needs https or localhost. The code can also be typed.
- People with a wallet or payments keep their row when they are removed, like people with bookings.
- Clubs have no stall (their decision, 2026-12-30): they earn only from passes for their events, shown on each event's page. The permission is locked for the club role (`neverFor` in `shared/src/roles.ts`). What a club was paid before stays in the history and in the fest's sales, but can no longer be refunded in the app.
- The totals on it are in a closed section (`Totals`) until someone opens it, because buyers can see that screen. This is only for display.
- The list has every payment, 50 to a page. The search is done by the server over all pages: every word has to fit the buyer, a note, the number or the exact amount.
- A stall can write its own note about a payment (their request, 2026-12-30). Only the stall sees it, after pressing "See note", because buyers can see the list. It is in its own table, `sale_notes`, because a trigger refuses any change in the passbook. The activity log says that a note was saved, not what it says.
- Earnings are added up from the history: total, refunds and what is left, in rupees and in number of payments. Event passes are counted on each event's page instead.
- The home page shows the last few lines of the history in the wallet box wherever they fit: beside the balance in a wide box, below it in a tall one. Only as many as fit are shown, so the box never grows because of them. "More" opens the whole history (`/wallet?tab=history`). In the history each line has its number, the same one the stall sees; a refund has the number of its payment (`lineNumber`).
- Wallet history and stall payments come 50 on a page, and every line can be reached, so an old payment can still be refunded.
- The pay popup looks like a payment app: the amount takes only digits and a point with two more, and phones show their number keypad. The tick flies out of the held button only after the server has saved the payment. After buying a pass, the tick and its popup grow into the ticket (`FromTick`). Every event pass shows what was paid for it, or "Free".
- Before paying, a buyer sees what they last paid this stall or for this event, and how long ago (`lastPurchase`), so nobody pays twice without noticing. Refunded payments are left out, and passes bought together count as one purchase.
- Someone who may only take payments sees just the Sales page (`isStallOnly` in `shared/src/auth.ts`). This is about a simple menu, not protection.

## Events and guests

```
event ──> room requested ──> approved ──> passes scanned at the gate
      └─> passes can go out at once, with the room "to be announced"
```

- **An event comes first; its room is a booking that points to it.** The room and time are read from that booking, so they can never disagree. An event has at most one waiting or approved request (`bookings_one_per_event`), and a booking always belongs to the club of its event (a foreign key over both columns).
- **Public events** are in everyone's schedule and may have a price. **Private events** are free, and exist only for the people their club adds: for anyone else the answer is "does not exist", and the timeline just says "Private event".
- Giving up only the room keeps the event and its passes; it goes back to "to be announced". Coordinators and admins see every event that has passes but no room, with the club's contact numbers.
- **Cancelling an event** does everything in one transaction: requests withdrawn, room freed, everyone who paid refunded. It is not possible once the event has started.
- **Contact numbers:** a club has up to two on its profile, shown on all its events, and up to three extra ones per event. A public event needs at least one.
- Pressing an event in the schedule or in "My passes" opens its description and details in a popup. The list itself shows only what is needed to choose. Arrows beside the popup, or the arrow keys, go through the list in its order.
- An event belongs to whoever made it. Other clubs get "does not exist" for its page.

## Guests from outside

```
club asks for a guest ──> admin approves ──> QR by email ──> scanned once at the main gate
                     └──> admin rejects with a reason ──> club changes it and asks again
```

- **The request** has a name, why they are coming, a link to their work, what they need, and an email. Link and needs are optional. Only web addresses are accepted as a link, because an admin clicks on it.
- **Only admins decide** (the "Manage users" permission). A decision counts only if the request is still waiting and is the one the admin saw: `asked_at` changes with every edit, so a club cannot swap the email just before the approval.
- **An approved request stays as it is.** To change something, the club removes the guest, which also stops the QR, and asks again.
- **The guest sees only** their name, the event, the club, its contact numbers, and the room once there is one. The email holds the QR as a picture and a link to the same pass, which always shows the current room. The code is after a `#` in the link, so it does not reach server logs.
- **Revoking.** Until the guest arrives, an admin can revoke the QR, with a reason for the club. The code is kept, so the main gate and the guest's own link can say that it was revoked. The club can change the request and ask again; a new approval makes a new QR. The guest gets no email about it.
- **Main gate:** each guest's QR works once, with the same single `UPDATE` as event passes. There is no second scan at the event. Guests may arrive before their room is decided.
- **Email** goes through Brevo's web API after the approval is saved. If it fails or is not set up, the approval stays, and the admin can send it again or copy the link. Made-up addresses (`@example.com`) never get one.
- **Demo accounts:** the demo club can ask only for made-up guests, and the demo admin sees, approves and scans only those. Otherwise any visitor could make us email strangers.

## Main gate

- **Scanning needs its own permission**, which an admin can give to any role, and which the security role has. The page is two big signs, Entry and Exit; pressing one opens the scanner for that way. Each answer is a popup, and the next person is scanned after OK. Someone who can do nothing else, besides seeing the history, sees only these pages (`isGateOnly` in `shared/src/auth.ts`).
- **Attendees** (the built-in role) each have one QR, on their "Gate pass" page. It works again and again, but only in turns: in, out, in. Someone who is inside cannot be let in again, so a copied QR does not let in a second person.
- **Entry times:** an attendee may have an earliest and a latest entry. Entering is possible only between them, also when coming back. Leaving is always possible, even after the times or the role have changed.
- Times come from the CSV, or are changed for one person on the Members page. Two empty times in a CSV change nothing; one empty time means no limit on that side.
- Each scan is one conditional `UPDATE` of `attendee_passes` and one line in `gate_scans`, saved together. If the same QR is scanned twice at once, only one counts. The lines are never changed, so they show who came and went, and when.
- **The history** has its own permission, which only admins have at first. It lists arrived guests, and every time an attendee went in or out, with who scanned them, 50 per page.
- Guests from outside enter here too, once, and are not scanned out.
- This is separate from events: an attendee still needs a pass for each event.

## Passes and check-in

- **A pass works for one event, once.** The club chooses up to how many people it lets in, 1 to 6, and they come in together with one scan. Each pass keeps the number it was given out with. The gate and the dashboard count people, not passes, and a scanned pass counts as full, because nobody types how many really came.
- **One person can get several passes** for an event, up to 100 at a time, and all of them or none. Each has its own QR and its own payment, so they are scanned and refunded one by one. All belong to the buyer's account, so the gate sees the buyer's name on each.
- **Asking twice pays once:** the app sends a key with each purchase, and a repeated request with the same key adds nothing. The rule is a unique index in PostgreSQL.
- **A club can limit the passes per person** (`passes_per_person`) and change that later. It is checked while the event's row is locked, so asking many times at once does not get past it. In a private event the club gives one pass to each person it adds.
- Anyone with "Get event passes" can get one for a public event until it ends, even before there is a room. The size of the room does not limit this; the gate only shows it.
- **A club can limit the passes** of a public event (`pass_limit`), and raise, lower or remove the limit later. It counts passes, not people. A limit below what is already out takes no pass away; there are just no new ones. Everyone who wants a pass waits in line for the event's row, so the last one is never given out twice.
- **A club can stop passes** and start them again (`passes_open`). Passes already given out keep working.
- **A paid pass** takes the price from the wallet in the same transaction that saves the pass, so there is never one without the other. The app sends the price and the number of people the person saw, and anything different is refused.
- Nobody can delete their own pass. Only the club can take one away.
- **Refunds are up to the club**, from its list of passes, and only while the pass is unused. The payment cannot be refunded from the Sales page, because the pass would stay.
- **Who may scan:** the club of the event and the helpers it added by email, for that event only. No role can scan everywhere, not even admin.
- **Used once:** check-in is one `UPDATE ... WHERE checked_in_at IS NULL`. If two gates scan the same pass together, PostgreSQL makes the second one wait, and then nothing matches.
- The QR holds a random 12-character code (30^12 possible) and no personal details. It is stored as it is, not hashed, because its holder must be able to open it again. Someone who shows a copied pass is stopped if the owner was already let in.
- The gate sees the name, so staff can compare it with an ID card. A refused pass says why, and when it was used.
- Payment, pass and guest QRs start with different words, so none is taken for another.
- People who hold passes or have let others in keep their row when they are removed.

## Menu and pages

- **One list decides the menu.** `client/src/lib/sections.ts` groups pages by job (Events, Room booking, Gate, Money, People) and leaves out what a person may not use. The sidebar, the bar at the bottom on phones and the tabs below a page title all read it, so they cannot disagree. It is only for display: the server refuses people.
- **Two kinds of tabs.** Tabs under the title are the pages of a section. Tabs inside a panel are lists in one box. Both use `components/Tabs.tsx`.
- **Computers** have the menu in a sidebar, because the lists need the height more than the width. Below 1280 px it is narrow, with the words below the icons.
- **Phones and tablets** have the menu at the bottom, with "More" when there are over five sections. It is hidden while scanning.
- **Title row.** On a computer the title, tabs and buttons of a page share one line (`pageTitle`), because lists scroll inside their box and need the height.
- **Width.** Pages fill the space beside the sidebar. From 1280 px the texts of a list row become columns (`rowTexts`), so more rows fit; below that they are stacked. Only single cards (a pass, scanning, a shared event) and the pages before signing in stay narrow.
- `/events?event=<id>` opens the details of an event, so an event opens the same way from every page.

## Home page

- Every kind of user has their own page at `/`, chosen by permissions and not by role names, so it also fits roles an admin creates. With "View dashboard" it is the dashboard, for people with a single job it is that page (Sales for stalls, Main gate for security), and for everyone else a summary of what they can use: gate pass, wallet, passes, events, and for coordinators the waiting requests.
- An address that does not exist, or that the person may not open, shows one and the same message and goes to `/` after 4 seconds. It does not say which of the two it was.

## Dashboard

- Top stalls and top clubs are two lists (their decision, 2026-12-30), because passes bring in much more than stalls. They are told apart by the payment: only one for a pass has an event.
- For people with "View dashboard", which only admins can have. One request, `GET /api/dashboard`, brings all numbers.
- Nothing is stored for it: every number is counted from the real tables, so it cannot drift away from them.
- All queries run in one read-only "repeatable read" transaction, so they see the same moment even while people pay and check in.
- The page asks again every 5 seconds while it is open. Simpler than a permanent connection (WebSocket), and enough for a handful of admins.
- "Now and next" is one list of events with their room, time and how many were let in.
- "Today" starts at midnight in India. Sales are payments minus refunds; footfall counts people let in, not people inside now.
- Pending approvals leave out requests whose time has already passed.

## Activity log

- Everything anyone does is one line in the table `activity`: who, what, whom it happened to, the event, the room, the amount, and the values before and after a change. Only people who manage users see it, at `/log`.
- **Done:** every action calls `record` inside its own transaction, so an action and its line are saved together or not at all. **Refused:** the middleware `watch` writes a line when a signed-in person was told no (403, 404 or 409). Forms that were filled in wrongly, and just looking at pages, are not written.
- `AsyncLocalStorage` remembers who is asking during a request, so functions deep inside do not have to be told.
- Lines cannot be changed or deleted: a trigger in PostgreSQL refuses it. There are no foreign keys, and names are copied, so a line stays true after someone is renamed or removed.
- The filters are in the address of the page, so they survive a reload and can be sent as a link. All of them can be combined, and PostgreSQL does the filtering.
- The demo admin only sees lines in which every person is made up, including the club of the event.
- The seed fills the log from the older bookings, payments, passes and scans. Changes that no other table remembers (sign-ins, edits, roles) start on the day the log was added.
- A new action needs a name in `shared/src/activity.ts`, a `record` call, and a line in `refusals.ts` for its address.

## Updates (the bell)

- Everyone has a bell at the top with news about them: a pass given or taken back, a refund, a room approved, rejected or lost, a guest decided, a new role, name or entry times. People with a pass for an event, and its helpers, also hear when it is cancelled, renamed, gets a room, moves or loses its room.
- Nothing extra is stored: the list is read from the activity log. So cancelling an event with 2000 passes writes one line and not 2000.
- Only what happened after someone got their pass counts, and never what they did themselves. Reasons written for the club are not shown to pass holders.
- Each person has one number, `users.updates_seen`: the newest line they have seen. Everything above it is new. It only goes up.
- The page asks every 15 seconds and shows the latest 50.
- "Cancel a room" and "Cancel a room request" are separate actions in the log, because only the first is news for pass holders.

## The public page of an event

- Every public event has a page at `/e/<id>` that opens without signing in. It is what the Share button gives out.
- It asks `GET /api/public-events/:id`, the only event address that needs no sign-in. It gives the same facts as the schedule, how many passes are left, and whether the event is cancelled.
- The phone numbers are sent only to people who are signed in, because anyone on the internet can open the page.
- A private event answers "not found", exactly like one that does not exist, so a link gives nothing away.
- Cancelled and past events keep their page, so an old link says what happened.
- "Sign in to get a pass" shows the Google button on the same page, so people end up at the event again. Getting the pass uses the same popup and rules as the schedule.
- A link shared in a chat shows no preview of the event there, because the page is built in the browser.

## Announcements

- People who manage users post to the whole fest: to everyone, or to chosen roles. A club posts on the page of its event, to everyone with a pass and its helpers, also after the event is cancelled or over.
- Every one is in the bell, on the home page (the newest) and on the Announcements page (the latest 100).
- Announcements ring through the activity log: `rings_as` is the number of the line that says it was posted. So the bell has one list and one count for everything.
- Someone who gets a pass later also sees the earlier announcements of that event.
- Removing one hides it everywhere, also in the bell. The log keeps that it was posted and removed. There is no editing: remove it and post again.
- Anyone can open the demo admin, so its announcements reach only made-up people, and it cannot remove real ones.

## Managing members

- Each email gets its own result, so valid ones are added even when others have mistakes.
- A person has one role, so adding someone who already has another role moves them.
- **Removing marks, it does not delete.** `users.removed_at` is set, so payments, passes and bookings keep pointing to a real row, and `personName` adds "(removed)" wherever the name is shown. It is a date and not a role, because a role would appear in every list of roles.
- A removed person is signed out and refused at every sign-in, and is missing from members, role counts and stalls. Their unused passes and gate QR no longer let them in; leaving by the main gate always works. Their wallet stays as it is.
- Only someone without any history is really deleted, and never someone with a BITS email: without a row, their next sign-in would make them a student again.
- A club with events ahead cannot be removed until it cancels them, because other people may have passes.
- **Adding them again**, by hand or CSV, brings back the same person with the role in the file. The result says how many came back and can undo it for all of them, in case the file was an old one. The log has it as "Bring back a person".
- The Members page lists everyone: admin, coordinator, security, vendor, club, added roles, attendee, student, then by name. PostgreSQL does the ordering and returns 50 people per page.
- The Members tab on the Roles page uses the same list component (`MemberList`), so both look and page the same way.
- Actions on several people follow the same rules as for one person, and report anyone who was not changed.
- Lists are saved in bulk inside one transaction, so 1000 people need a handful of queries and a failure halfway saves nobody.
- CSV upload (`mail,role,earliest entry,latest entry`, up to 1000 people; the times are optional) follows the same rules, and reports bad lines by line number. If an email is listed with two different roles or times, neither line is used.
- Entry times are Indian time, such as `2026-12-30 09:00`. Excel rewrites them when it saves a CSV, so `30-12-2026 09:00` and `30/12/2026 9:00 AM` work too, always with the day first.
- Admins cannot be added or removed on the page.
