# Architecture

```mermaid
flowchart LR
  B[React client] -->|/api JSON| E[Express API]
  E -->|Drizzle| P[(PostgreSQL)]
```

In development Vite serves the client and forwards `/api` to Express. In production Express will serve the built client, so both share one origin.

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
| wallets | one per user; balance >= 0 |
| wallet_transactions | append-only; unique wallet + idempotency key |
| coupons | redeemable by exactly one of a vendor or an event; single use |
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

Nobody may approve or reject a booking they requested themselves, whatever their permissions (to be enforced on the server with booking).

Admins may create more roles. PostgreSQL refuses the last two rows for every role except admin. The other X limits are in `isLocked` (`shared/src/roles.ts`): the server refuses them and the page greys them out, using the same function.

## Decisions

| Decision | Reason |
|---|---|
| Permissions as columns on `roles` | The set is small and fixed by our code; no extra table or join. Adding one needs a migration |
| One Express app, no microservices | One developer; simple to deploy and debug |
| Shared Zod schemas | Runtime validation and types come from one definition |
| Exclusion constraint for bookings (planned) | PostgreSQL rejects overlaps even when approvals arrive together |
| Server-side sessions, not JWTs | Logout and suspension take effect immediately |
| Conditional updates for redemption (planned) | Only one simultaneous scan can succeed |

## Managing members
- Each email gets its own result, so valid ones are added even when others have mistakes.
- A person has one role, so adding someone who already has another role moves them.
- Removing a BITS person makes them a student again. Removing anyone else deletes their account, because only an admin can let them in. Revisit this before bookings and wallets exist: those records must not disappear with the person.
- The Members page lists everyone: admin, coordinator, vendor, club, added roles, attendee, student, then by name. PostgreSQL does the ordering and returns 50 people per page.
- Manage Members on the Roles page uses the same list component (`MemberList`), so both look and page the same way.
- Actions on several people follow the same rules as for one person, and report anyone who was not changed.
- Lists are saved in bulk inside one transaction, so 1000 people need a handful of queries and a failure halfway saves nobody.
- CSV upload (`mail,role`, up to 1000 people) follows the same rules, and reports bad lines by line number. If an email is listed with two different roles, neither line is used.
- Admins cannot be added or removed on the page. Students cannot be removed, only moved.
