# Campus Fest platform

Solo entry for the DADU Hackathon ("One Platform to Run a Campus Fest"). Deadline: 31 Dec 2026.
Working rules: `DADU_Hackathon_Master_Project_Prompt.md`. Official rules: `Hackathon DADU 2nd Semester 2026-27.pdf`.
The developer knows Python and is learning this stack: teach as you build, one complete feature at a time.

Judging: baseline 25%, technical quality 25%, creativity 20%, UX 15%, deployability 10%, docs 5%.

## Stack
React + Vite + Tailwind + TanStack Query, Express 5, PostgreSQL 17, Drizzle ORM/Kit, Zod, strict TypeScript.
Do not swap in Next.js, Prisma or MongoDB.

## Structure
- `shared/` Zod schemas for the API contract; types are inferred from them
- `server/src/modules/<feature>/` everything for one feature; `db/` schema and seed; `middleware/`
- `server/drizzle/` generated migrations (never edit one that has been applied)
- `client/src/pages/`, `client/src/components/`, `client/src/lib/` (data hooks). Page addresses are in `App.tsx`; the menu and page tabs are in `lib/sections.ts`
- `docs/` architecture, AI-usage log and learning progress

## Commands
`npm run db:up`, `npm run dev`, `npm run typecheck`, `npm test`, `npm run build`
After changing `server/src/db/schema.ts`: `npm run db:generate`, read the SQL, then `npm run db:migrate`. Seed: `npm run db:seed`. `npm run db:simulate` empties the local database and fills it with a fest where yesterday was day 1.

## Tests
`server/test/`, run with Vitest against separate databases, `fest_test` and one copy per worker (`fest_test_1` to `_4`), recreated on every run. Test files run at the same time, so they must not depend on each other. Needs `npm run db:up`. Add tests for every permission, money and booking rule.

## Conventions
- No `any`; prefer inferred types. Validate all input with Zod on the server.
- Authorization is enforced on the server; frontend checks are only for display.
- Colours: use the names in `client/src/index.css` (`bg-surface`, `text-ink`, ...), never fixed ones such as `bg-white`, so dark mode keeps working. Indigo (`brand`) is the only accent: no second colour (coral and amber were tried) and no colours per club (their decision, 2026-12-30). Every pass is shown in a `components/Ticket.tsx`, and the sign-in page is one large ticket.
- Pages for visitors look like a gig poster (a trial since 2026-12-30): large names, days and times from `components/Poster.tsx`, one coloured block per page. Tools for work (forms, tables, admin, gate) stay plain.
- Icons come from `components/icons.tsx` and stand next to a word: menu, box titles, event details and buttons that start something. Not on Cancel or Close, and not in list rows.
- Every button and row gets slightly darker while pressed, never lighter, and a text link fainter (one rule in `index.css`, and `rowOpener` for rows). Subtle and without a fade (their request, 2026-12-30). A button that waits for the server says so: "Saving…".
- Font: Plus Jakarta Sans, stored in the project. Each weight has one job, listed in `client/src/index.css`.
- Pages with lists use `fittedPage`, `pageTitle`, `panel` and `panelScroll` from `client/src/components/styles.ts`, so they share one layout. `pageTitle` sets the height and the size of the buttons beside the title; red buttons use `dangerButton`. The menu is a sidebar from 1024 px (their request, 2026-12-30; narrow until 1280 px), and the bottom bar for less. Tabs use `components/Tabs.tsx`; data that is not there yet uses `components/Loading.tsx`. Pages are as wide as the window, so on a computer the texts of a list row stand beside each other with `rowTexts` (their requests, 2026-12-30).
- Text fields use `TextBox` with a limit from `LIMITS` (`shared/src/limits.ts`), and the same limit in the Zod schema.
- Say "room" in everything people read; the code and table say `venue`. "Entry times", "Sign in", "Take payments" likewise have one name each.
- A function that can refuse returns an `Outcome` from `server/src/outcome.ts`; routes send it with `refused` and `badRequest`.
- Money is integer paise. Times are `timestamptz`, shown in IST.
- Integrity rules live in PostgreSQL (constraints, conditional updates), not only in code.
- Seed data is fictional: the rules forbid real personal data.
- Commit messages follow Conventional Commits: `type(scope): summary`, e.g. `feat(bookings): add approval route`. Types: feat, fix, docs, test, refactor, style, chore. One purpose per commit.
- Log significant AI-assisted work in `docs/ai-usage.md`. Keep `docs/prompts.md` current by adding new prompts word for word from the session transcript; leave out private details.

## Teaching
Learning matters as much as shipping. Keep replies calm and short, with one main idea at a time.
- Answer the exact question first, then add context.
- Teach prerequisites first, in dependency order. If the same thing is asked again, look for the missing prerequisite.
- For a significant feature, library or concept: what it is, the problem it solves, why we use it, how it works, how it connects to the rest.
- Explain code in meaningful sections, using our own files and Python comparisons.
- Separate essential, related and advanced knowledge. Explain alternatives and trade-offs behind decisions.
- Do not set the developer exercises, quizzes or coding tasks (their request, 2026-12-26). Write the code, explain it, and answer their questions.
- Keep `docs/learning-progress.md` current. Never mark something understood only because it was explained.

## Access decisions (details in `docs/architecture.md`)
- Google login only, no passwords. One role per person, from the `roles` table. Built-in: student, attendee, club, vendor, admin. Also added: coordinator (approves bookings), security (only scans at the main gate). Admins can create more.
- Nobody may approve or reject their own booking request.
- Admin emails come from `.env`. Admins add other users by typing emails or by CSV (`mail,role`, and for attendees `earliest entry,latest entry`); Excel files and detailed upload error handling come later.
- Removing someone (their decision, 2026-12-30) sets `users.removed_at`: no access, but their history keeps their name with "(removed)". Adding them again brings them back. Any new query that lists or lets in people must leave out removed ones.
- Admins can edit role permissions, within limits fixed in code.
- `req.user` holds the logged-in person and permissions. Check permissions, never role names.
- Demo login: buttons on the login page for `demo.<role>@example.com` accounts. The demo admin sees and changes only `@example.com` people (`madeUpOnly` in `modules/roles/members.ts`).

## Status
- [x] Foundation: venue list from PostgreSQL to React
- [x] Google login, sessions, users and roles tables, role given at login
- [x] Roles page (Discord-style): permissions tab, members tab, create and delete roles, add people by typed emails or CSV
- [x] Members page: everyone in role order, search, role filter, change role or remove several at once
- [x] Profile page, barebones: contact numbers for clubs (picture and more details later)
- [x] Display names (their decision, 2026-12-29): chosen once at the first sign-in, before anything else opens; not for admins. Names may repeat, and have only letters and spaces. Admins correct wrong ones on the Members page
- [x] Demo login: one shared made-up account per role, switched on by `DEMO_LOGIN=on`
- [x] Booking: request, approve or reject with a reason, cancel, no-overlap rule in PostgreSQL, one scrollable timeline of all venues, booking hours set by an admin (`fest_settings`), rooms blocked by an admin (status `blocked`)
- [x] Flexible booking: clubs give durations, cutoffs and preferences, and a coordinator reviews, sets things by hand, orders priorities and allots everyone together (`docs/flexible-booking.md`). Built before the wallet at the developer's request
- [x] Wallet: buy coupons of any amount into one balance (their decision, 2026-12-27), pay a stall by scanning its permanent QR or typing its 4-digit code (their decision, 2026-12-29), stalls see payments live and refund them. Clubs cannot sell: they earn only from event passes (their decision, 2026-12-30). Rules in `docs/architecture.md`. Still to try with a real camera
- [x] Changing approved bookings (their request, 2026-12-30): coordinators and admins move one within what the club asked for, or delete it with a reason. The club and people with a pass are told
- [x] Approve a room request with an optional note for the club (their request, 2026-12-30)
- [x] Revoke the QR of an approved guest (their request, 2026-12-30), until they arrive, with a reason for the club
- [x] Booking settings (their decision, 2026-12-28): an admin chooses flexible or normal requests for the whole fest, and can only switch once every waiting request is decided. An admin can also stop and start new requests
- [x] Venues: an admin adds and edits them, one by one or by CSV (`name,capacity`), and deletes them (their request, 2026-12-30). This sets `venues.deleted_at`: any new query that offers rooms must leave out deleted ones
- [ ] Rest of the booking additions: clubs can edit a waiting request; the flexible form warns about small or taken rooms; requests whose time has passed stop saying "Waiting"; clubs are told about decisions
- [x] Events first (their decision, 2026-12-28): a club makes an event (public, or private with people it adds; free or paid), then requests its one room. Until then it shows "to be announced", but passes can already be bought. Coordinators and admins see events with passes and no room, with the club's contact numbers.
- [x] Guests from outside (their decision, 2026-12-29, replaces invitation links): a club asks (name, why, link to their work, needs, email), an admin approves or rejects, and the guest gets a QR by email, scanned once at the main gate by a role with that permission. They see only name, event, club, contact and room. No scan at the event
- [x] Main gate for attendees (their decision, 2026-12-29): each has one QR, scanned in and out in turns. Entry only between the times from the CSV or the Members page, leaving always. Two big signs, Entry and Exit, then the scanner; the history (guests, attendees) has its own permission. Still to try with a real camera
- [x] Passes and check-in: QR passes, scanned once, only by the event's club and the helpers it adds (no role permission). One pass can be for up to 6 people together (the club chooses). One person can buy several, up to the club's limit per person (their decision, 2026-12-29). Paid from the wallet; nobody can delete their own pass, only the club removes or refunds. No limit by room size (their decision, 2026-12-27). Still to try with a real camera
- [x] Stopping and limits (their request, 2026-12-29): a stall can stop payments, a club can stop an event's passes or limit how many there are in total or per person, and change that at any time
- [ ] Emails to guests are built (Brevo) but not switched on: they need an account, and `BREVO_API_KEY`, `EMAIL_FROM` and `APP_URL` (`docs/deployment.md`). Not yet tried with a real email
- [x] Home page at `/` for every kind of user (their request, 2026-12-29), chosen by permissions; unknown or forbidden addresses redirect to it after 4 seconds. Venues moved to `/venues`
- [x] Admin dashboard: live (every 5 seconds) pending approvals, rooms in use, sales, footfall. Rules in `docs/architecture.md`
- [ ] Remind them (asked 2026-12-29): CSV export and import wherever people usually expect it. Exports: payments and earnings, members, passes and guests of an event, bookings, venues, wallet history. Imports: guests; members and venues already have one
- [x] Activity log (their idea, 2026-12-29): every action and refused attempt, with filters, at `/log` for people who manage users. A new action must call `record` and be added to `refusals.ts`. Rules in `docs/architecture.md`
- [x] Updates with a bell for everyone: read from the activity log, chosen in `modules/updates/updates.ts`
- [x] Announcements: admins to everyone or some roles, clubs to people with a pass for their event. All of them go to the bell (their decision, 2026-12-29)
- [x] Stall list in the wallet: names, open or closed, press to pay. No menu of items (their decision, 2026-12-29)
- [x] Public page for each public event at `/e/<id>`, with a Share button. Opens without signing in; phone numbers only after signing in
- [ ] Remind them (asked 2026-12-29): go back and check the permissions of every role once
- [x] Layout review (their request, 2026-12-30): menu grouped by job, bottom bar on phones, schedule search and filters, new event page, two-step allotment, one Sales page. They declined only C1, a first question "I know the room and time / I'm flexible" in the room request
- [ ] The developer goes through `docs/checklist.md` by hand (written 2026-12-30). Ask how it went, and fix what they found
- [ ] UI/UX polish, after the creative features: clear loading/error/empty messages, accessibility, first-time user walkthrough
- [x] Load test, request limits, security headers and the one-page note (`docs/security.md`). Demo accounts will not exist in the final version, so do not mention them in the note or limit them further (their decision, 2026-12-31)
- [ ] Pitch, five minutes: the video is made (2026-12-31, the 720p copy is in `pitch/`); the developer still records the narration
- [ ] Deployment on Vercel + Render, at the very end (their decision, 2026-12-26). Settings are written and tested locally; steps in `docs/deployment.md`. Until then, test QR scanning with the laptop camera on localhost

## After the MVP (do not build earlier)
Upcoming features (their decision, 2026-12-31; Fest Pulse is dropped, and the pitch names these four):
1. **Photos** for events and stalls.
2. **Biometric payments** on phones: fingerprint or face.
3. **Important alerts by email.**
4. **Campus map** with the venues.

Earlier ideas, not in the pitch:
1. **Decision timeline**: who approved or rejected a request, when and why.
2. **Activity graph** (their idea, 2026-12-27): activity over about the last 6 hours, counting coupon redemptions and QR scans.

## Known issues
- With demo login on, the demo admin and coordinator can decide, move, delete and block real people's bookings, and the demo admin can change the booking hours and delete rooms. Decide before going online.
- `bookings_no_overlap` exists only in the migrations (`0010`, changed in `0012`), not in `schema.ts`: Drizzle cannot describe it.
- `npm audit` reports 4 moderate warnings from drizzle-kit's old esbuild dependency. Development-only; the suggested fix is a breaking downgrade.
- Locally the API port is `API_PORT`, because preview tools set `PORT` for the Vite page. Hosts set `PORT`.
