# AI usage disclosure

Tool: Claude Code (Claude Opus 5.6), in the Claude desktop app.

Workflow: the developer sets requirements and approves plans; the AI proposes, implements and tests one feature at a time, and explains it. The developer makes the design decisions and studies the code by asking questions about it; the AI writes the code. Each entry below records what actually happened.

Full prompts, word for word: [prompts.md](prompts.md).

## Log

### 2026-12-25: Planning
- **Prompts:** the full `DADU_Hackathon_Master_Project_Prompt.md`, then the organisers' brief PDF.
- **AI produced:** requirements analysis, architecture, schema proposal, roadmap, creative ideas.
- **Review:** the plan was checked against the brief, which added event coupons and more weight on creativity.

### 2026-12-25: Foundation
- **Prompt:** "let us finish the mvp first and then focus on creative shit but remember this idea. we need not follow the day wise plan, we can go a bit faster if we finish things early."
- **AI produced:** all code so far: workspace setup, Docker database, `venues` table, migration, seed, API and page, plus these documents.
- **Tested by the AI:** type check, production build, repeated seeding, capacity constraint, API success/404/malformed JSON, database outage and recovery, page at phone size.
- **Bugs found and fixed:** API and page competed for one port; malformed JSON returned 500 instead of 400.
- **Developer review:** pending.

### 2026-12-25: Venue location removed
- **Prompt:** "remove the location, name is the location. also what would the unq id be"
- **AI produced:** removal from schema, shared type, seed and page, plus migration `0001_drop_venue_location`.
- **Tested by the AI:** type check, migration, API response and page.
- **Developer review:** pending.

### 2026-12-25: Case-insensitive venue names
- **Prompt:** "can we have case insensitive unique?"
- **AI produced:** unique index on `lower(name)` and migration `0002_venue_name_case_insensitive`.
- **Tested by the AI:** differently cased duplicate rejected, new name accepted, repeated seeding, type check, API response.
- **Developer review:** pending.

### 2026-12-25: Learning sessions
- **Prompts:** questions about the existing code (imports, types, Zod, Drizzle, React, state), then a set of teaching instructions, summarised under "Teaching" in `CLAUDE.md`.
- **AI produced:** explanations, the teaching rules and `docs/learning-progress.md`. No application code changed.

### 2026-12-26: Learning sessions
- **Prompts:** short questions while going through the venue slice step by step: migrations, seeding, endpoints, `fetch` and `await`, React Query, Vite, Node, Express, middleware and error handling.
- **AI produced:** explanations and the revision notes in `docs/learning-progress.md`. No application code changed.
- **Developer involvement:** walked through the main files with the AI and answered questions about them; results are in the progress tracker in that file.

### 2026-12-26: Prompt log
- **Prompt:** "Yes, create it", after asking how complete the AI documentation was.
- **AI produced:** `docs/prompts.md`, extracted by script from the saved session transcripts.
- **Checked by the AI:** searched the log for email addresses, local paths and leftover system text; none found.

### 2026-12-26: Roles design and users table
- **Developer decided:** Google login, five roles, one role per person, editable permissions with fixed limits, CSV import, and the name, display name and profile picture columns.
- **AI produced:** the permission table, the remaining columns (email, role, Google ID, created date), the code and migration `0003_users`.
- **Tested by the AI:** invalid role and differently cased duplicate email rejected, two users without a Google ID accepted, role change works.
- **Developer review:** pending.

### 2026-12-26: Roles table
- **Prompt:** "let us not go with enum. let us go with a table of roles and if a user is to be added their role shd be one of the entry in this table"
- **Developer decided:** a roles table instead of the AI's suggested enum, so that new roles can be added.
- **AI produced:** the `roles` table, foreign key and migrations `0004_drop_role_enum` and `0005_roles_table`.
- **Tested by the AI:** new role usable, unknown role rejected, differently cased duplicate rejected, role in use cannot be deleted.
- **Developer review:** pending.

### 2026-12-26: Permissions as columns
- **Prompt:** "no there is no need for a separate table for permissions. let permissions be columns in the roles table."
- **Developer decided:** permission columns instead of the AI's suggested separate table.
- **AI produced:** nine columns, their defaults, the admin-only check and migration `0006_role_permissions`.
- **Tested by the AI:** defaults listed, normal permission can be switched on, admin-only permission rejected for another role.
- **Developer review:** pending.

### 2026-12-26: Approve bookings unlocked
- **Prompt:** "approve bookings need not be hardlocked."
- **AI produced:** the changed rule and migration `0007_unlock_approve_bookings`.
- **Tested by the AI:** another role can now be given approval; dashboard and user management are still refused.
- **Developer review:** pending.

### 2026-12-26: Coordinator role
- **Prompt:** "yea fine coordinator role seems fair"
- **Developer decided:** a separate role for approving bookings, and nobody approves their own request.
- **AI produced:** migration `0008_coordinator_role` and its default permissions.
- **Tested by the AI:** the role and its permissions listed from the database.
- **Developer review:** pending.

### 2026-12-26: Google sign-in button
- **Prompt:** "yea start with the google login"
- **Developer decided:** Google login instead of passwords, and created the Google client ID.
- **AI produced:** the login page and its settings. New library: `@react-oauth/google` (Google's button as a React component).
- **Tested by the AI:** type check, build, no database secret in the browser files, button appears. A real sign-in must be tested by the developer.
- **Developer review:** pending.

### 2026-12-26: Server check for Google sign-in
- **Prompt:** "Google sent us your signed note." (result of the developer testing the button)
- **AI produced:** `POST /api/auth/google`, the login page connection and `apiPost`. New library: `google-auth-library` (Google's own, checks the signature).
- **Tested by the AI:** missing note, plain email, copied note with a wrong signature, unsigned note and broken JSON are all refused. A genuine sign-in must be tested by the developer.
- **Developer review:** pending.

### 2026-12-26: Roles at login and sessions
- **Prompts:** "why does it logout on refresh?" and "go ahead with step 3"
- **AI produced:** the `sessions` table (migration `0009_sessions`), role assignment, session cookie, logout, and the header with avatar. New library: `cookie-parser`.
- **Tested by the AI:** each role rule, lookalike email domains, ten simultaneous first logins, expired and made-up sessions, a role changed during a session, logout, and the page after a reload. Checked with a temporary script and made-up users, not saved as automated tests.
- **Developer review:** pending.

### 2026-12-26: Login check
- **Prompt:** "dude dont ask me to do tasks", after the AI had set this as an exercise.
- **AI produced:** `requireLogin`, used on the venues route.
- **Tested by the AI:** venues refused without a login and with a made-up cookie.
- **Tested by the developer:** Google sign-in with a BITS account, as student and as admin.
- **Developer review:** pending.

### 2026-12-26: Roles and permissions page
- **Prompt:** the developer's roles design from earlier that day, then "aight committed" as the go-ahead.
- **AI produced:** `requirePermission`, the roles API and page, navigation, and the first saved tests. New libraries: `react-router` (pages with their own address), `vitest` and `supertest` (tests).
- **Tested by the AI:** 27 automated tests for sign-in roles, sessions, permissions and locked limits; switches, role creation, duplicate names and phone layout in the browser.
- **Developer review:** pending.

### 2026-12-26: Two-panel roles page and members
- **Prompt:** two Discord screenshots and "make the ui sum like this. let the right side only have permissions and manage members tab."
- **AI produced:** the role list with Permissions and Manage Members tabs, and the members API (search, add by email, remove).
- **AI choices to review:** good emails are added even if others fail; adding someone who has another role moves them; removing a BITS person makes them a student, removing anyone else deletes their account.
- **Tested by the AI:** 9 new automated tests (36 in total); switches, adding, removing and phone layout in the browser.
- **Developer review:** pending.

### 2026-12-26: Adding people by CSV
- **Prompt:** "yea sure. if a csv contains existing user, either update their role or keep it the same. obv they cannot be admin"
- **AI produced:** the CSV reader, import route and upload page. No new libraries. Test files now run at the same time, each worker with its own database.
- **AI choices to review:** 500 people per file (the developer raised it to 1000); an email listed with two different roles is refused.
- **Tested by the AI:** 7 new automated tests (43 in total); a mixed file and an empty file in the browser, on desktop and phone sizes.
- **Developer review:** pending.

### 2026-12-26: Changing one person's role
- **Prompt:** "make it 1000 also, beside the cross, give a button to change the role to sum else", with a screenshot.
- **AI produced:** the change-role menu, which reuses the add-members request, and the higher limit. The first version saved people one at a time and was slow at 1000, so the AI rewrote it to save them in bulk.
- **Tested by the AI:** a 1000-person upload as an automated test; changing roles in the browser on desktop and phone sizes.
- **Developer review:** pending.

### 2026-12-26: Members page
- **Prompt:** "add a members tab alongside roles tab which lists ppl in the order of roles and then ascending name wise..." (full text in the prompt log).
- **AI produced:** the page, the list with search, role filter and pages, and bulk change-role and remove. The developer then asked for the role filter to allow several roles, using checkboxes, and then to look like Excel's column filter, and for the CSV upload button here too. The upload page then became a drag-and-drop popup at the developer's request, and the per-person dropdowns became a change symbol that opens a searchable list of roles.
- **AI choices to review:** 50 people per page; the selection is kept when the page or filter changes; the Roles page now uses the same role order.
- **Tested by the AI:** 8 new automated tests (52 in total); order, filters, selection across pages and bulk actions in the browser, plus the phone layout.
- **Developer review:** pending.

### 2026-12-26: Frozen top bar, separate scrolling and made-up people
- **Prompts:** "make the top bar frozen and give separate scroll bar for the roles and permissions" and "can u populate the db with fake data?"
- **AI produced:** the page layout in which only the content scrolls, and 147 made-up people in the seed script.
- **AI choices to review:** on phones the Roles page has one scroll bar, because only one side shows at a time; made-up people use example.com addresses, which nobody can sign in with.
- **Tested by the AI:** scrolling and switching roles in the browser on desktop and phone sizes. This caught a crash when switching roles, which the AI had just introduced and then fixed.
- **Developer review:** pending.

### 2026-12-26: Our own confirmation popups
- **Prompt:** "wherever u are using browser alerts for confirmation, use our own confirmation pop ups"
- **AI produced:** one shared popup (`ConfirmDialog.tsx`), used for removing people, changing several people's role and deleting a role.
- **AI choices to review:** Cancel has the focus, so pressing Enter by accident does nothing.
- **Tested by the AI:** each popup, confirming and cancelling, in the browser on desktop and phone sizes.
- **Developer review:** pending.

### 2026-12-26: Members page redesign
- **Prompt:** "i dont fancy the members page right now. it feels inconsistent and like a patchwork and bad ux"
- **AI produced:** a drawing of a new layout, which the developer approved before any code changed. Then one shared list (`MemberList.tsx`) for the Members page and Manage Members: one box, one toolbar, coloured role buttons and page arrows.
- **AI choices to review:** clicking the role changes it, replacing the change symbol; the bin shows only on the row being pointed at, except on touch screens; search is hidden while people are ticked.
- **Tested by the AI:** all 52 automated tests; pages, selection, role changes, filter and popups in the browser on desktop and phone sizes.
- **Developer review:** pending.

### 2026-12-26: Dark mode
- **Prompt:** "add dark mode"
- **AI produced:** one list of colours named by their job, each with a light and a dark value (`client/src/index.css`), and a switch in the top bar. No new libraries.
- **AI choices to review:** it follows the device until someone uses the switch; the choice is saved in that browser only, not in the account.
- **Tested by the AI:** every page and popup in dark mode, switching both ways, reloading, a device set to dark, phone size, and the built version.
- **Developer review:** pending.

### 2026-12-26: One layout for Roles and Members
- **Prompt:** "make members page consistent with the roles page"
- **AI produced:** shared layout styles used by both pages: a title that stays in place, and boxes that scroll inside.
- **AI choices to review:** the Roles page was put in boxes too, instead of removing them from Members; page arrows below the list show only on phones.
- **Tested by the AI:** scrolling, popups at the end of a list, and changing page, in the browser on desktop and phone sizes and in dark mode.
- **Developer review:** pending.

### 2026-12-26: Top bar
- **Prompt:** "now focus on the top bar"
- **AI produced:** a one-row top bar (`TopBar.tsx`) with the page links beside the name, and an account menu holding the email, role and Log out.
- **AI choices to review:** Log out now takes two clicks; on phones the page links stay on a second row.
- **Tested by the AI:** links, the menu, logging out and the theme switch in the browser on desktop and phone sizes, in light and dark mode.
- **Developer review:** pending.

### 2026-12-26: Profile page and theme menu
- **Prompt:** "in this, for now just add profile and theme. profile will take to the profile page where they can edit it which for now will be barebones. theme will have a > icon next to it with options of light dark and system"
- **AI produced:** Profile and Theme in the account menu, a profile page for editing the display name, and `PATCH /api/auth/me` to save it.
- **AI choices to review:** names are 1 to 50 characters with at least one letter or number; two people may have the same name; the sun/moon button stays in the top bar.
- **Tested by the AI:** 5 new tests (57 in total pass), and the menu, themes and saving in the browser on desktop and phone sizes.
- **Developer review:** pending.

### 2026-12-26: Account popup restyled
- **Prompt:** "fancy out that pop up a bit. the theme shd open the list on the side and make that list a bit fancy too. i want you to keep the design consistent"
- **AI produced:** icons, a role label and a theme list that opens beside the menu; one shared popup style now used by every small popup.
- **AI choices to review:** on phones the theme list opens underneath, because there is no room beside the menu.
- **Tested by the AI:** the menu, theme list and role filter in the browser on desktop and phone sizes. This caught popups staying light for a moment after switching to dark, now fixed.
- **Developer review:** pending.

### 2026-12-26: Account menu cleaned up
- **Prompts:** 156 to 160 in `prompts.md` (right-aligned items, red Log out, theme list on hover, "this whole thing feels weird. clean it up", then left-aligned with the list on the right, then a click keeps the list open).
- **AI produced:** one alignment and one row style for the menu and the theme list, opening on hover, and no theme switch in the top bar.
- **AI choices to review:** the picture is no longer repeated inside the menu; the list closes 0.2 seconds after the mouse leaves; the login page has no theme switch; on narrower windows the menu moves left so the theme list fits.
- **Tested by the AI:** hovering, clicking, touch and Escape in the browser, on desktop and phone sizes, in light and dark mode.
- **Developer review:** pending.

### 2026-12-26: Demo login
- **Prompt:** "fine add demo logins"
- **AI produced:** one shared made-up account per role with a button for each on the login page, and the `DEMO_LOGIN` setting that switches them on.
- **AI choices to review:** the demo admin sees and changes only made-up people; demo accounts cannot be moved or removed while the setting is on; the demo admin can still change role permissions, which affects everyone.
- **Tested by the AI:** 8 new tests (65 in total pass), and logging in and out as all six roles in the browser, on desktop and phone sizes.
- **Developer review:** pending.

### 2026-12-26: Preparing to go online
- **Prompt:** "fine i guess we can go with vercel + render"
- **AI produced:** `render.yaml`, `vercel.json`, a production start command and `docs/deployment.md`.
- **AI choices to review:** Render's free database expires after 30 days; migrations and seed data run in the build; demo login is on.
- **Tested by the AI:** the build, migration, seed and start commands on a clean copy with an empty database, in production mode; 66 tests pass. Not yet run on Render or Vercel.
- **Developer review:** pending.

### 2026-12-26: Room booking
- **Prompt:** "aight let us do the room booking."
- **AI produced:** the `bookings` table and its migration, the booking API, the day view on the Venues page, the request form, the Bookings page and 23 tests.
- **AI choices to review:** several people may request the same time but only one can be approved; bookings last at most 24 hours; people with bookings cannot be deleted; undecided requests show only their time to others.
- **Tested by the AI:** 89 tests, including ten overlapping requests approved at the same moment; the request, approve, reject and cancel flows in the browser on desktop, and the pages at phone size and in both themes.
- **Developer review:** pending.

### 2026-12-26: Fest timeline and booking hours
- **Prompt:** the developer's idea: one bar that scrolls across all days, with the start and end of the fest set by an admin (prompt 172).
- **AI produced:** the `fest_settings` table, the server rules with tests, the scrollable timeline and the admin's form.
- **AI choices to review:** clicking a free time opens the request form; a fest lasts at most 14 days; changing the times never deletes bookings.
- **Tested by the AI:** 92 tests; in the browser with 49 made-up rooms, on desktop and phone.
- **Developer review:** pending.

### 2026-12-26: Sample rooms and bookings
- **Prompt:** "Add 50 rooms"
- **AI produced:** 46 more made-up rooms and 229 made-up bookings in the seed (`seed-bookings.ts`).
- **AI choices to review:** running the seed again does not bring back people an admin removed.
- **Tested by the AI:** run twice on an empty database; no approved bookings overlap and none are outside the booking hours.
- **Developer review:** pending.

### 2026-12-26: Blocking rooms
- **Prompt:** "give admin the ability to block certain rooms at certain times"
- **AI produced:** the `blocked` status and its migration, the server rules with tests, the block form and the striped blocks on the timeline.
- **AI choices to review:** everyone can see the reason for a block.
- **Tested by the AI:** 99 tests, including a block and an approval at the same moment; in the browser on desktop and phone.
- **Developer review:** pending.

### 2026-12-26: Blocking a room that is already booked
- **Prompt:** "Let admin override" (prompt 175, chosen from three options the AI offered)
- **AI produced:** a second step in the block form that lists the bookings to cancel, and the reason shown to each club.
- **AI choices to review:** the server cancels only bookings the admin has seen; clubs see it on the Bookings page, with no email.
- **Tested by the AI:** 103 tests; in the browser on desktop, and the club's view at phone size.
- **Developer review:** pending.

### 2026-12-26: Merging overlapping blocks
- **Prompt:** 176 in `docs/prompts.md` (the rule and its examples came from the developer)
- **AI produced:** the merge inside the blocking transaction, with tests for every kind of overlap.
- **AI choices to review:** different reasons are kept side by side; blocks that only touch stay separate.
- **Tested by the AI:** 110 tests. Not tried in the browser, because the page did not change.
- **Developer review:** pending.

### 2026-12-27: Font
- **Prompts:** 177 and 178 in `docs/prompts.md` (the developer chose the font from five options)
- **AI produced:** Plus Jakarta Sans stored in the project, and one job for each of four weights.
- **AI choices to review:** a new dependency, `@fontsource-variable/plus-jakarta-sans` (open font licence); slightly wider spaces between words.
- **Tested by the AI:** types and build; login, Venues, Bookings, Roles and Members on desktop, and Members and Venues at phone size.
- **Developer review:** pending.

### 2026-12-27: Design of flexible room booking
- **Prompts:** 179 to 190 in `docs/prompts.md`
- **Developer's idea:** flexible durations and cutoffs, allotment in an order the coordinator chooses, and an optional list of preferred rooms and start times.
- **AI suggested:** minimum time first, chained moves, and trying many plans with a score.
- **Developer decided:** fit the most clubs by default, search for up to 7 seconds, and show text while it runs.
- **Result:** `docs/flexible-booking.md`

### 2026-12-27: Flexible room booking
- **Prompt:** 191. The developer chose to build it before the wallet.
- **AI produced:** the allotment algorithm, two tables, the server routes, the flexible form, the "Allot rooms" tab and sample requests.
- **AI choices to review:** waiting requests for an exact time take part too; one search at a time; the draft can be changed only by unticking (bookings can be moved since prompt 210).
- **Mistake found and fixed by the AI:** refusing a plan halfway first kept the bookings already saved; now an error undoes them all.
- **Tested by the AI:** 146 tests, including 40 made-up fests; in the browser as a club and a coordinator, on desktop and phone.
- **Developer review:** pending.

### 2026-12-27: Deciding by hand and priorities
- **Prompts:** 193 to 198, then 201 to 204 (club preferences in the popup, fewer priority numbers, and one form for every request)
- **Developer's idea:** the three steps (review, priority, allot), setting any mix of room, start and duration, and clubs sharing a priority. The developer also found that listing a single slot is an advantage, and chose to keep "fit the most clubs".
- **AI produced:** priority levels in the algorithm, migration `0015`, the three steps and their tests.
- **Mistakes found and fixed by the AI:** the search used all 7 seconds when a request was set to a room that was not its first preference; an older test file left bookings behind, so other tests could fail depending on their order.
- **Tested by the AI:** 156 tests; the whole flow in the browser on desktop, two of the three steps at phone size.
- **Developer review:** pending.

### 2026-12-27: Request popup and room view of the draft
- **Prompts:** 205 to 214
- **Developer's idea:** the two-column popup, the room view with its colours, and changing a booking from both views.
- **AI produced:** the layout, the room view (it reuses the Venues timeline), the change popup and two tests.
- **AI choices to review:** a booking can only move to what its club accepts. The developer questioned why requests without a room could not be placed from the draft, so that was added.
- **Mistake found by the developer:** priority numbers kept their gaps (5 and 7) after other requests left the list. They now close up to 1, 2, ...
- **Tested by the AI:** 159 tests; in the browser: moving, a clash, leaving out, a blocked time and approving on desktop, both views at phone size.
- **Developer review:** pending.

### 2026-12-27: Wallet, coupons and payments
- **Prompts:** 219 and 220
- **Developer decided:** a coupon is pretend money of any amount (usually ₹200 or ₹500) that goes into one balance, and people pay from that balance. The AI had suggested one coupon per item.
- **AI produced:** migration `0016`, the wallet server code, the Wallet and Payments pages, sample payments and tests.
- **AI choices to review:** paying with a one-time QR that lasts 2 minutes; the stall types the price; refunds of the whole amount by the same stall; at most ₹5,000 per coupon and ₹10,000 per wallet.
- **New libraries:** `qrcode` (draws QR codes) and `qr-scanner` (reads them with the camera).
- **Mistake found and fixed by the AI:** the shared popup told the page late that it had closed, which could close the next popup. Found by taking payments quickly one after another.
- **Tested by the AI:** 180 tests, including ten stalls using one code at the same time; the whole flow in the browser on desktop and phone, with a simulated camera. Not yet tried with a real camera.
- **Developer review:** pending.

### 2026-12-27: Hold to refund
- **Prompt:** 223. The developer's idea.
- **AI produced:** a button that works only when held for one second, by mouse, finger or keyboard. Screen readers can still click it.
- **Tested by the AI:** short and full presses with mouse and keyboard in the browser.
- **Developer review:** pending.

### 2026-12-27: Events, guests and invitations
- **Prompts:** 224 to 226. The developer chose to do guests before the booking additions.
- **AI produced:** migration `0017`, events made from approved bookings, the schedule, the guest list, private invitation links and the page where a guest answers.
- **AI choices to review:** guests need no account; the club copies and sends the link itself; a link is shown only once; guests can change their answer until the event starts.
- **Tested by the AI:** 192 tests; in the browser as a club and as a logged-out guest, on desktop and phone.
- **Not built yet:** passes and check-in, and sending the links by email.
- **Developer review:** pending.

### 2026-12-27: Passes and check-in
- **Prompts:** 227 and 228
- **Developer decided:** the size of the room does not limit how many passes are given out. The AI had built a limit that also kept seats for invited guests; it was removed.
- **AI produced:** migration `0018` (one part moved by hand, because the generated order would have failed), passes for students and guests, the Check-in page, sample passes and tests.
- **AI choices to review:** anyone who may scan passes can do it for every event; passes work before the event starts, so gates can open early; a new invitation link also replaces the guest's pass.
- **Mistake found and fixed by the AI:** the camera only read the middle two thirds of the picture, so a phone held close was ignored. This also affected wallet payments.
- **Tested by the AI:** 206 tests, including ten gates scanning one pass at the same moment; the whole flow in the browser with a simulated camera, on desktop and phone. Not yet tried with a real camera.
- **Developer review:** pending.

### 2026-12-28: Admin dashboard
- **Prompt:** 229
- **AI produced:** the dashboard page, the one request behind it, and tests.
- **AI choices to review:** which numbers and lists are shown; refreshing every 5 seconds instead of a permanent connection; page links move to a second row in the top bar for people with more than six pages.
- **Mistake found and fixed by the AI:** with the new link, Roles and Members no longer fitted in the admin's top bar.
- **Tested by the AI:** 213 tests; in the browser, a payment and a check-in appeared without reloading; desktop, phone, dark mode, and with the server stopped.
- **Developer review:** pending.

### 2026-12-28: Booking settings and venues
- **Prompts:** 230 to 233
- **Developer decided:** an admin, not each club, chooses between flexible and normal bookings; every waiting request must be decided before switching; an admin can stop and start requests, and add and change venues, also by CSV.
- **AI produced:** migration `0019`, the settings, the form for normal requests, the venue popups, a CSV reader that understands quotes, and tests. The members' CSV popup became a shared one.
- **AI choices to review:** requests whose time has passed do not prevent switching; stopping still lets coordinators decide waiting requests; making a room smaller keeps its bookings; venues cannot be deleted yet.
- **Tested by the AI:** 232 tests, including a request and a switch at the same moment; the whole flow in the browser as admin, club and coordinator, on desktop and phone.
- **Developer review:** pending.

### Events before rooms, paid and private events (2026-12-28)
- **Developer decided:** an event is made first and its room is requested for it; events are public or private, free or paid; passes can be bought while the room is to be announced; the club decides about refunds; one room per event; only the club and its helpers scan; clubs have contact numbers, also shown to coordinators and admins.
- **AI produced:** migrations `0020` (moves existing bookings to events) and `0021`, the server rules, the pages, sample data and tests.
- **AI choices to review:** private events are always free; bookings that had no event became private events (the developer then had those removed and the samples added again); giving up only the room keeps the event; free passes could be given back by their holder (the developer then removed that); a public event needs a contact number; the "Scan passes" role permission is gone.
- **Tested by the AI:** 261 tests, including paying twice at once, refunding while scanning, and cancelling while someone buys; the migration on a copy of the real database; the pages in the browser as student, club, helper, coordinator and admin.
- **Developer review:** pending.

### Group passes and paid sample events (2026-12-28)
- **Developer decided:** a club chooses how many people one pass lets in, up to 6, and all of them come in with one scan; paying needs holding the button; people cannot delete their passes; more of the sample events cost something.
- **AI produced:** migration `0022`, the rules, the pages, sample prices and tests.
- **AI choices to review:** the price is for the whole pass; a pass keeps the number it was given out with; invited guests always get a pass for one.
- **Tested by the AI:** 266 tests, and buying and scanning a pass for 4 in the browser.
- **Developer review:** pending.

### Codebase cleanup (2026-12-28)
- **Prompt:** 243
- **Developer asked for:** real removal of obsolete code across all layers, without breaking features or data.
- **AI removed:** the allotment's old "exact" requests, which could no longer occur; a second set of routes and hooks for listing, moving and removing members; seed code that only repaired older sample data; unused types, options and API fields. Repeated helpers for hashing, names and transactions became one each.
- **AI choices to review:** Manage Members on the Roles page now uses the same routes as the Members page; applied migrations and database columns were left alone.
- **Tested by the AI:** 266 tests, types, build, a fresh seed run twice, and the changed pages in the browser.
- **Developer review:** pending.

### Event popup (2026-12-28)
- **Prompts:** 244 to 252
- **Developer decided:** pressing an event opens a popup with its description and all details; no refund line under a pass; a way to go to the next event, with the whole card swiping between the arrows on a spring (the first version, a short fading slide, was rejected); popups close with a click outside, and ask first when typed work or a chosen file would be lost.
- **AI produced:** the popup, used by the schedule and "My passes", and a shorter schedule list.
- **AI choices to review:** descriptions and contact numbers moved from the list into the popup; arrows beside the popup and the arrow keys; no question when buying coupons or typing a payment code.
- **Tested by the AI:** 266 tests; opening, buying from the popup and writing a description in the browser.
- **Developer review:** pending.

### Stall codes for payments (2026-12-29)
- **Prompts:** 254 to 256
- **Developer decided:** paying works like UPI: every stall has one permanent QR and a 4-digit code, and the buyer scans or types it and pays. This replaced the buyer's one-time QR.
- **AI produced:** migrations `0023` and `0024`, the payment rules, the pay popup, the stall's code and poster, and tests.
- **AI choices to review:** the buyer types the price; paying needs holding the button; the stall's list updates every 2 seconds and shows a short payment number to compare; a code stops working when the person's role may no longer take payments.
- **Tested by the AI:** 268 tests, including one wallet paying from six phones at once; paying by typing and with a simulated camera, and printing the poster, in a browser.
- **Developer review:** pending.

### Display names (2026-12-29)
- **Prompts:** 267 to 269
- **Developer decided:** everyone except admins chooses a display name at the first sign-in, before anything else opens, and cannot change it later. Several people may have the same name. Names have only letters and spaces.
- **AI produced:** the page, the server rule that blocks everything until a name is chosen, and a way for admins to correct a name.
- **AI choices to review:** admins get their Google name without other characters; letters of every language count; people who manage users may change their own name.
- **Corrected by the developer:** the AI first refused names that were already in use.
- **Tested by the AI:** 299 tests, and three newcomers (student, club, vendor) in a browser. Not tried with a real Google account.
- **Developer review:** pending.

### Stall pages (2026-12-29)
- **Prompts:** 260 to 262, 264 to 266
- **Developer decided:** a vendor has only the tabs Payments and Earnings; totals live on Earnings, with the whole payment history in pages; the QR is large on the left with the payments on the right; a refresh button that turns until the next automatic update.
- **AI produced:** the Earnings page and its numbers, the new layout and the button.
- **AI choices to review:** the two tabs depend on permissions (taking payments and nothing else), not on the role's name; clubs get Earnings too, without event passes.
- **Mistakes found by the developer:** the lists first stopped at the newest 100 payments, and the poster printed dark when dark mode was picked in the menu.
- **Tested by the AI:** 284 tests; both pages at phone and computer size, 123 payments over three pages, the button, and printing in dark mode.
- **Developer review:** pending.

### Text limits (2026-12-29)
- **Prompt:** 259
- **Developer asked for:** a character limit on event names, descriptions and every other relevant field.
- **AI produced:** one list of limits used by the server and the pages, a text box with a counter, and wrapping of very long words.
- **AI choices to review:** the numbers in `shared/src/limits.ts`; older limits became tighter, such as 100 to 60 for event names.
- **Tested by the AI:** 282 tests, one per field at and over its limit; every page with the longest texts at phone and computer size.
- **Developer review:** pending.

### Stopping payments and passes, and limited passes (2026-12-29)
- **Developer asked for:** vendors and clubs can stop buying, and events can have a limited number of passes that the club can change or remove later.
- **AI produced:** a switch on the Payments page, a switch and a limit for each public event, and the checks on the server.
- **AI choices to review:** the limit counts passes, not people; lowering it below what is out takes nobody's pass away; stopping does not touch refunds or passes already given out.
- **Tested by the AI:** 307 tests, including ten people asking for the last three passes at once; the pages at phone and computer size.
- **Developer review:** pending.

### Guests decided by an admin (2026-12-29)
- **Prompt:** 272. The whole flow is the developer's idea: the club's request, the admin's decision, the QR by email, the main gate, and what the guest may see.
- **Developer also decided:** a new permission for the main gate, each QR works once, no second scan at the event, and the old made-up guests are deleted.
- **AI produced:** migrations `0026` and `0027`, the server rules, the request form, the Guests, Main gate and pass pages, the email, new samples and tests.
- **AI choices to review:** the link and the needs are optional; an approved request cannot be edited; the email also has a link to a page that shows the current room; Brevo as the email service.
- **New library on the server:** `qrcode`, which the pages already used.
- **Mistake found and fixed by the AI:** the generated migration removed the same rule twice and would have failed.
- **Tested by the AI:** all tests, including two admins deciding together and four scans at once; the whole flow in the browser on desktop and phone; the QR picture of the email was read back. **Not tested:** a real email, a real camera.
- **Developer review:** pending.

### Main gate for attendees (2026-12-29)
- **Prompt:** 273. The developer's idea: one QR per attendee, scanned out before entering again, and entry times from the CSV.
- **Added later** (prompt 275): a security role that can only scan at the main gate, with a demo login (migration `0029`).
- **Added later** (prompt 276): the two big signs and the history with its own permission are the developer's idea (migration `0030`).
- **Home pages** (prompts 288 to 291): one per kind of user at `/`, the message and redirect for wrong addresses, and the gate pass popup were asked for by the developer; the AI chose what each summary lists.
- **Several passes** (prompts 292 and 293): buying more than one and the club's limit per person were asked for by the developer; the AI chose one QR and one payment per pass, and at most 100 at a time.
- **AI produced:** migration `0028`, the rules, the Gate pass page, Entry and Exit on the Main gate page, the times in the CSV and on the Members page, sample times and tests.
- **AI choices to review:** whoever scans picks Entry or Exit; leaving is always possible; no times means any time; coming back is also only possible within the times; guests from outside are still scanned once.
- **Tested by the AI:** all tests, including one QR scanned five times at once; entry, exit and the CSV times in the browser on desktop, the pages at phone size. **Not tested:** a real camera.
- **Developer review:** pending.

### 2026-12-29: Activity log
- **Prompts:** 295 to 297, after an audit of the whole app (prompt 294, no code changed). Logging every single action with extensive filters, like a Discord mod log, is the developer's idea.
- **AI produced:** migration `0032`, the recording in every action, refused attempts, the Log page and its filters, filling the log from older data, and tests.
- **AI choices to review:** only people who manage users see it; lines can never be deleted; refused attempts are kept but typing mistakes are not; the demo admin sees made-up people only.
- **Tested by the AI:** all tests, including a line that is undone with its action and eight people at once; the page and filters in the browser on desktop and at phone size.
- **Developer review:** pending.

### 2026-12-29: Updates with a bell
- **Prompt:** 295. Chosen by the developer from the list of the audit.
- **AI produced:** migration `0033`, the updates read from the activity log, the bell, and tests.
- **AI choices to review:** which actions are news and for whom, the wording, a check every 15 seconds, the latest 50 only.
- **Fixed on the way:** sticky table headings covered the menus of the top bar; one test file left an event behind, which made others fail depending on their order.
- **Tested by the AI:** all tests; the bell in the browser on desktop and at phone size.
- **Developer review:** pending.

### 2026-12-29: Announcements
- **Prompts:** 295 and 301. A choice whether an announcement also goes to the bell was built and then removed (prompt 303): every one goes there.
- **AI produced:** migration `0034`, the rules for who posts and who gets it, the Announcements page, the tab on the event page, the box on every home page, and tests.
- **AI choices to review:** clubs can still post after an event is cancelled; no editing; the demo admin reaches only made-up people.
- **Tested by the AI:** all tests; posting and reading in the browser as admin, stall, security, student and club, some of them at phone size.
- **Developer review:** pending.

### 2026-12-29: Stall list
- **Prompts:** 304 and 305. The AI had planned to show what each stall sells; the developer stopped that, so it is only names.
- **AI produced:** the Stalls tab in the wallet, the list on the server, and tests.
- **AI choices to review:** closed stalls stay in the list but cannot be pressed; admins are left out; clubs are in it, because they can take payments.
- **Tested by the AI:** all tests; the list and the payment form in the browser, the list also at phone size.
- **Developer review:** pending.

### 2026-12-29: Public event page
- **Prompts:** 295 and 306.
- **AI produced:** the address without a login, the page, the Share button, and tests.
- **AI choices to review:** phone numbers only for people who are signed in; private events answer "not found"; cancelled and past events keep their page.
- **Tested by the AI:** all tests; in the browser signed out at phone size, signing in from the page with a demo account, the pass popup, a cancelled event, and Share, where the test browser blocked copying and the link was shown instead. Not tried: a copy that succeeds, Google sign-in from this page, and the share menu of a real phone.
- **Developer review:** pending.

### 2026-12-30: Layout and menu
- **Prompts:** 307 (a review of every page, no code changed), 308 and 309. The developer accepted every suggestion except C1, a new first question in the flexible room request.
- **AI produced:** the grouped menu and the bar at the bottom on phones, one look for tabs, schedule search and filters, a new order for the dashboard and home page, the event page with a checklist and one row per person, the event form in groups, the allotment in two steps, Payments and Earnings merged into Sales, and one dialog for all booking settings.
- **AI choices to review:** which pages belong together, the names "Rooms", "Gate", "Money" and "People", and that the checklist treats helpers as optional.
- **Fixed on the way:** the calendar crashed in browsers where `scrollTo` returns a promise.
- **Tested by the AI:** all tests; the pages in the browser as admin, club, student, stall, security and coordinator, on a computer, some at phone and tablet size, some in dark mode. Not tried: the "Now" button and "On now" during the fest, and a real phone.
- **Developer review:** pending.

### 2026-12-30: Removing people without losing history
- **Prompts:** 310 to 315. Keeping the person and only marking them as removed is the developer's idea, instead of the refusal the AI had built. So is the count when many people come back.
- **AI produced:** migration `0036`, the rules, the "brought back" box with its undo, and tests.
- **AI choices to review:** a date instead of a role; a removed student cannot sign in again until an admin adds them; a club with events ahead has to cancel them first.
- **Tested by the AI:** all tests; removing, uploading an old list, and undoing it in the browser.
- **Developer review:** pending.

### 2026-12-30: Wording and code clean-up
- **Prompts:** 317 to 319. A review of everything that felt artificial (no code changed), then its sections 1 to 5 and `architecture.md`.
- **AI produced:** one name for each thing people read ("room", "entry times", "Take payments"), shorter texts, one way to show loading, errors and dates, the upload popup built on the shared one, filters that work alike, a shorter log line, one list instead of two on the dashboard, sample events with different names, one way for the server to refuse (`server/src/outcome.ts`), and two long functions split into parts.
- **AI choices to review:** the names it settled on.
- **Not done:** an automatic formatter, because it would hide these changes among thousands of others.
- **Tested by the AI:** all tests; the changed pages in the browser as the demo admin, some at phone size.
- **Developer review:** pending.

### 2026-12-30: Deleting a room
- **Prompt:** "add ability to delete a room".
- **AI produced:** migration `0037`, the rules, the Delete button in the edit popup with the list of what gets cancelled, and tests.
- **AI choices to review:** a room with bookings can be deleted after the admin agrees to cancel them; past bookings keep its name; a room added later with the same name is a new one.
- **Tested by the AI:** all tests; in the browser, deleting an empty room, and the list for a booked one without going through with it.
- **Developer review:** pending.

### 2026-12-30: Changing approved bookings
- **Prompt:** "add an ability for them to modify (as long as it is within what club selected) and delete the bookings. the club will be notified of the same and so will its pass buyers."
- **AI produced:** moving and deleting on the server, the Edit and Delete buttons in the Decided list, the news in the bell, and tests.
- **AI choices to review:** a normal booking can be deleted but not moved; deleting needs a reason; nobody can change their own booking this way; nothing can be changed after the start.
- **Tested by the AI:** all tests, and moving and deleting a temporary booking in the browser.
- **Developer review:** pending.

### 2026-12-30: Approving with a note
- **Prompt:** "add an option to approve with a note".
- **AI produced:** migration `0038`, "Approve with note" for normal requests, a note field in the allotment draft, the places where the club reads it, and tests.
- **AI choices to review:** a plain approval stays one click; a note has at most 200 characters; only the club sees it, not people with a pass.
- **Tested by the AI:** all tests; both screens in the browser with made-up replies, so nothing was saved.
- **Developer review:** pending.

### 2026-12-30: More colour
- **Prompt:** "whats ur take on the theme of the site? do u think a bit more colour can go", then "i am down for a warm accent". Coral, also in the menu, tabs and bell, was tried and turned down: "go back to before its horrendous". Then amber went as well: "remomve the yellow too". The developer turned down a colour for each club: "it will make things messy".
- **AI produced:** the wallet balance as an indigo card, passes that look like tickets, a welcome and icons on the sign-in page.
- **AI choices to review:** indigo as the only colour; lists, forms, admin and gate pages stay plain; the QR stays black on white.
- **Tested by the AI:** types and build; in the browser, light on a computer and dark at phone size. The guest's pass and signing in from a shared event page were not looked at. No server code changed, so the tests were not run again.
- **Developer review:** pending.

### 2026-12-30: Revoking a guest's QR
- **Prompt:** "add an option to revoke qr of an approved guest".
- **AI produced:** migration `0039`, the Revoke button under Decided, the refusal at the main gate, what the club and the guest see, and tests.
- **AI choices to review:** revoking needs a reason; it is not possible once the guest has arrived; the club can ask again and then gets a new QR.
- **Tested by the AI:** all tests; the button and the guest's page in the browser with made-up replies.
- **Developer review:** pending.

### 2026-12-30: What deleting a room costs
- **Prompt:** "show the consequences of deleting a room as in how many bookings will get lost and shi".
- **AI produced:** one question that counts the bookings, passes, requests and blocked times that are affected and lists the bookings, and tests.
- **AI choices to review:** the wording, and that passes stay valid without a room.
- **Tested by the AI:** all tests; in the browser at both sizes, deleting one empty temporary room.
- **Developer review:** pending.

### 2026-12-30: Poster look on home and events
- **Prompt:** "so is there no way to make the ui a lil bit more interesting and non generic", then "i am leaning towards A" after seeing three drawn looks.
- **AI produced:** drawings of a poster, a timetable and a ticket look; then the poster look on the home page of visitors, the schedule and the popup of an event.
- **AI choices to review:** the home page first had one event in huge letters, which the developer had removed ("the big poster shd go"); clubs and coordinators keep their boxes at home; long names get smaller letters.
- **Tested by the AI:** types and build; in the browser as student, attendee and club, light on a computer and dark at phone size, with a name of 59 letters. The coordinator's home page and an event that is on now were not looked at. No server code changed, so the tests were not run again.
- **Developer review:** pending, a trial to judge on the real site.

### 2026-12-30: Icons
- **Prompt:** "add some icons across the site".
- **AI produced:** icons in the computer's menu, box titles, dashboard numbers, event details, search fields and the buttons that start something. They are drawn in the project, with no new package.
- **AI choices to review:** always next to a word, never alone; none on Cancel, Close, Approve and Reject, or in long lists.
- **Tested by the AI:** types and build; in the browser as student, admin and club, light on a computer and dark at phone size. The tests were not run again, as no server code changed.
- **Developer review:** pending.

### 2026-12-30: Visual audit
- **Prompt:** a pasted brief for an exhaustive visual audit: find and fix spacing, overflow, size and consistency problems on every page, without a new design.
- **AI produced:** the corrections and the report `docs/ui-audit.md`. The worst: menus off the screen on phones, menu links lost on tablets, and an invisible keyboard ring in dark mode.
- **AI choices to review:** tablets now have the bottom bar; boxes with few lines are no longer as tall as the page; new colours for role dots.
- **Tested by the AI:** all 427 tests, types and build; every page as every role at five sizes on a separate copy with made-up data. What was not looked at is listed in the report.
- **Developer review:** pending.

### 2026-12-30: Sidebar and more height for lists
- **Prompt:** the title took too much space above lists that scroll inside themselves; then, move the top bar to a sidebar on the left. Later: pages as wide as the window, a balance as tall as the box beside it, and hover feedback on the account button. The totals on the Sales page hide after 5 seconds. List rows became columns on computers, to use the width, and the wallet box on the home page shows the last transactions. The sign-in page became one large ticket (their request: "make the sign in page better"), with the fest's dates, a countdown and the BITS Pilani emblem (an image the developer supplied).
- **AI produced:** title, tabs and buttons on one line on computers, and `Sidebar.tsx`, which replaces the top bar there. Phones and tablets keep the bar at the bottom.
- **AI choices to review:** the sidebar is narrow below 1280 px; the bell and the account are at its bottom; on Rooms the smaller admin buttons are under "More" below 1536 px.
- **Tested by the AI:** the main pages of every role at laptop sizes in a browser, its menus in light and dark, then all tests, types and build.
- **Developer review:** pending.

### 2026-12-30: Payment screen, and the tick that becomes a ticket
- **Prompt:** a payment popup like a UPI app, with the number keypad on phones; the last purchase at that stall or event; a tick that grows out of the hold button and, for passes, turns into the ticket with its QR; the price on the pass. Also: Room booking only for people who can request or approve rooms.
- **AI produced:** the new amount screen, `LastPurchase.tsx` with two server routes, `FromTick.tsx`, and the room permission check on the server.
- **AI choices to review:** refunded payments do not count as the last purchase; passes bought together count as one; people who ask their device for less movement see no animation.
- **Corrected after the developer's feedback:** the underline, the Done button that took attention from the tick, the box that jumped, and a moment without any box when buying from an event's popup.
- **Tested by the AI:** all 431 tests, types and build; laptop and phone sizes in a browser, with payments faked in the page. Not tried on a real phone.
- **Developer review:** they tried the animation themself and said it works. The rest is pending.

### 2026-12-30: Sales page: search, notes and closed totals
- **Prompt:** make the totals a section that opens on a click, add a search bar, check that all transactions can be reached, and let stalls add a note to one. On the same evening: the wallet box on the home page for all sizes, and feedback on "Try again".
- **AI produced:** the search on the server, the table `sale_notes` with its migration, `NoteDialog.tsx`, and tests for all of it.
- **AI choices to review:** only the stall sees its notes; the totals no longer hide by themselves after 5 seconds, because they start closed.
- **Tested by the AI:** all tests, types and build; the page at five sizes with 120 made-up payments that existed only in the test browser.
- **Developer review:** pending.

### 2026-12-30: Pressed buttons, and clubs no longer sell
- **Prompt:** give every button feedback on a click, then calmer: darker and back to normal. Clubs should earn only from event passes.
- **AI produced:** one rule for pressed buttons in `index.css`, working texts such as "Approving…", and migration `0041` that takes the stall away from the club role.
- **AI choices to review:** the permission is locked for clubs, so an admin cannot switch it on again; an old payment to a club can no longer be refunded in the app.
- **Tested by the AI:** all tests, types and build; 238 kinds of buttons, links and rows pressed in a browser. Not tried on a real phone.
- **Developer review:** pending.

### 2026-12-31: Load test, limits and the security note
- **Prompt:** "make a plan for the whole security", then "except 1 u can do the rest" (1 was limiting the demo accounts).
- **AI produced:** a load test and an access check on a separate copy, request limits, a waiting line for passes, security headers, tests and `docs/security.md`.
- **AI choices to review:** the limits of 300 and 1,000 a minute, and the list of allowed addresses in `vercel.json`.
- **Tested by the AI:** all 442 tests, types and build; 1,000 people asking for 20 passes; the built page with the new headers, signing in as the demo student. Not tried: a real Google sign-in and the camera with the new headers.
- **Developer review:** pending.

### 2026-12-31: Signing out on other devices
- **Prompt:** "give a log out elsewhere button inside the profile".
- **AI produced:** the button on the profile page, its address on the server, a line in the activity log and a test.
- **AI choices to review:** it signs out at once, without asking first.
- **Tested by the AI:** all tests, types and build; in the browser with two real sign-ins.
- **Developer review:** pending.

### 2026-12-31: Pitch video and a simulated fest
- **Prompt:** make the five-minute pitch as an edited video of real screen recordings, in dark mode, with overlays and zooms; replace the local data with a fest whose first day is over; show security, load and the admin's control.
- **AI produced:** `server/src/db/simulate-fest.ts` (`npm run db:simulate`), the recordings, the edit, the captions, the narration text and the music mix. Two helper agents made the editing tool and the narration.
- **AI choices to review:** all wording in the video and narration. The waiting time in the load test is shown twice as fast, and the video says so. People and sales are simulated, and the video says so.
- **Measured for the video, on the developer's laptop:** 500 people asked for the last 100 passes at once: 100 sold, 400 refused, no errors, Rs 10,000 taken, all answered in 7.4 s. Ten approvals for one room at once: 1 accepted. One payment sent five times: charged once.
- **Second version, after the developer's feedback:** one music track throughout, the cursor always in frame, dropdowns opened with the mouse, a larger app window, and the camera picture no longer mirrored. The open dropdowns are drawn with recording-only styling, because a browser's own menus cannot be recorded.
- **Fixed in the app because of the video:** the "More" menu on the room calendar was partly hidden behind the date header (`Popover.tsx`). Types and build checked, and tried in the browser.
- **Not tried:** a real phone camera. The scans in the video use the app's real scanner with a prepared camera picture.
- **Developer review:** pending.

## Chat links
- [Claude Code session 1](https://claude.ai/code/cshk_01VFtPgGEJZxtuL8ip6mEtJy5uga2WvZN6qNRkLgwyzhx9)
- [Claude Code session 2](https://claude.ai/code/cshk_01VFtPgG9tQoPHhjA82s5jds6RZtLqQ9uVuYWcZ467qpsa)
- [Claude Code session 3](https://claude.ai/code/cshk_01VFtPgEjQV2qUqCujwWv7mTA32eWij1auvzezQbovApyf)
