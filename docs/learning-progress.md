# Learning progress

Last updated: 2026-12-26

**Part 1** is for revision: read it top to bottom, since each section builds on the one before.
**Part 2** tracks what has actually been shown to be understood.

🔁 = took a few tries, so go over it again.

---

# Part 1: Revision notes

## 1. The big picture
- A web app has three parts: **frontend** (what people see), **backend** (rules and data requests), **database** (storage).
- Ours: `React ⇄ Express (running in Node) ⇄ PostgreSQL`.
- **PERN** = PostgreSQL, Express, React, Node.
- The frontend and backend never run each other's code. They only talk through requests.
- The browser must not reach the database directly, or anyone could read or delete everything.

## 2. Languages, libraries and programs
- **Language**: what you write in. TypeScript, JavaScript, SQL, HTML, CSS.
- **Library**: ready-made code you import. React, Express, Drizzle, Zod, React Query.
- **Program / tool**: something you run. Node, Vite, PostgreSQL, Docker, Git.
- **Node** runs JavaScript outside the browser, like the `python` command.
- "Express runs in Node" = Node is the running program, Express is code it executes.
- **npm** installs packages, like `pip`. They go in `node_modules`.
- **React** makes the frontend easier. **Express** makes the backend easier (like Flask).
- Both could be done without the library, with much more work.

## 3. JavaScript and TypeScript
- TypeScript = JavaScript + types.
- Types are checked **before** running, then removed. They do nothing at runtime.
- `const x = 5`: a variable that cannot be reassigned.
- `const rows: Venue[]`: a type annotation, "a list of venues".
- `() => ...`: a function without a name, like `lambda`.
- `` `/api${path}` ``: JavaScript's f-string.
- `!` means "not". `throw` is Python's `raise`.
- `.map(...)` is like a list comprehension.
- **Calling vs handing over** a function: `apiGet()` runs now; `() => apiGet()` is a recipe to run later.

### Imports and exports
- `import { asc } from "drizzle-orm"` = `from drizzle_orm import asc`.
- Starts with a dot: our own file. No dot: a package.
- `export` lets other files import something.
- `import type`: only needed for checking, gone at runtime.
- `@group/package`: the `@` marks a group name. `@fest/shared` is our own folder.

### Types from existing things
- `typeof venue` (in a type) gives the type of that value.
- `z.infer<typeof venueSchema>` gives the type of the **data** the checker accepts.
- `typeof venueSchema` alone gives the type of the **checker**: the cookie cutter, not the cookie.

### File extensions
- `.ts` = TypeScript. `.tsx` = TypeScript + JSX.
- `tsx` is also the name of the tool that runs our server. Unrelated.

## 4. Database: PostgreSQL and Drizzle
- A **table** is like a strict spreadsheet: rows are items, columns are facts.
- Each column has a type: `text`, `integer`, `uuid`.
- `.notNull()`: cannot be empty.
- **Primary key** (`id`): identifies the row and never changes. For the system.
- `name` is for people, and could change, so it is not the ID.
- UUIDs are hard to guess, but do not replace permission checks.
- **Constraint**: a rule the database enforces itself (capacity above 0, unique name).
- Unique ignoring case: a unique index on `lower(name)`.
- Rules in the database hold even when two requests arrive together.
- **Drizzle** lets us use PostgreSQL from TypeScript, like SQLAlchemy. It writes the SQL.
- `db.select().from(venues).orderBy(asc(venues.name))` = `SELECT ... FROM venues ORDER BY name ASC`.

### Migrations 🔁
- `schema.ts` is the drawing of the house. Changing it does not change the database.
- A **migration** is the work order: SQL that changes the real table.
- Routine: edit `schema.ts` → `db:generate` → **read the SQL** → `db:migrate`.
- `generate` compares `schema.ts` with the last snapshot. No difference, no file.
- PostgreSQL remembers which migrations have run.
- Never edit an applied migration. Add a new one.
- Dropping a column deletes its data for good.
- **Seeding** puts demo rows in the table. Migrations change its shape.

## 5. Zod 🔁
- A library for **checking data while the program runs**, like Pydantic.
- Build a checker: `z.object({...})`. Run it: `.parse(data)`.
- `.parse` throws if the data is bad. `.safeParse` answers yes or no.
- Bonus: `z.infer` gives a TypeScript type from the same rules.
- Needed because TypeScript cannot see data that arrives from outside.
- Three layers: **TypeScript** checks our code, **Zod** checks incoming data, **PostgreSQL** checks what is saved.
- `schema.ts` (Drizzle) describes the **table**. `shared/src/venues.ts` (Zod) describes the **JSON**. They differ when something must stay private, like a password hash.

## 6. HTTP: how the two sides talk
- The browser sends a **request**, the server sends a **response**.
- **Method**: `GET` reads, `POST` sends something new.
- **Path**: what you want, e.g. `/api/venues`.
- **Body**: the data, as JSON.
- **Status codes**: 200s worked, 400s the request was wrong, 500s the server failed.
  - 400 broken request, 401 not logged in, 403 not allowed, 404 no such address, 409 conflict.

### Ports 🔁
- `localhost` = this computer. A **port** is a numbered room in it.
- 5173 = Vite (the page). 3000 = Express (the data). 5432 = PostgreSQL.
- Stopping one does not stop the others.

## 7. Backend: Express
- **Route**: an address plus the code that answers it.
- A route does three things: hears the request, asks the database, sends the answer.
- `req` is the incoming request. `res` is the reply we send.
- `app.ts` decides **who** answers. `routes.ts` **gives** the answer.
- `app.ts` imports `routes.ts`, not the other way round.
- Import chain: `index.ts → app.ts → routes.ts → db`.
- New feature = new `server/src/modules/<feature>/routes.ts` + an import and an `app.use` line in `app.ts`.

### Middleware 🔁
- Code that runs between the request arriving and the route answering.
- It either replies (stop) or calls `next()` (carry on).
- Express goes through `app.ts` from top to bottom, so order matters.
- Example in our app: `express.json()` reads JSON bodies.

### Errors
- `notFound` checks nothing. Reaching it means nothing above matched, like an `else`.
- When a route throws, Express skips to `errorHandler`, like an `except`.
- Express recognises an error handler by its **four** parameters.
- `errorHandler` asks whose fault it was: the sender's → 4xx, ours → 500.
- Log the real error, send the user a generic message.

### Security
- Hiding a button is only visual. Anyone can send the request directly.
- So: hide it to be helpful, **check on the server to be safe**.

## 8. Waiting: async and await 🔁
- A **Promise** means "not here yet, but coming": the food-stall token.
- `await` pauses **this function** until it arrives. The rest of the page keeps working.
- `await` needs an `async` function.
- When to use it: does this wait for something **outside my program**? Network, database, files: yes. Text already in memory: no.
- The **browser** does the waiting, not our code. `await` is a bookmark to come back to.
- `res.json()` in the browser reads the reply, so await it. `res.json(rows)` on the server sends it, so don't.

### fetch
- `fetch` sends a request, like `requests.get`.
- It does **not** throw on 404 or 500, only when there is no reply at all.
- `res.ok` is true for status codes in the 200s. We check it and throw ourselves.

## 9. Frontend: React
- A **component** is a function that returns a piece of the page.
- **Props** are its arguments.
- You describe what the page should look like. React makes the changes.
- `App.tsx` is the frame. `VenuesPage.tsx` is the page inside it.

### JSX
- HTML-like tags inside JavaScript. Vite turns them into function calls.
- `{ }` inserts a value. `className` is HTML's `class`.
- Capital letter = our component. Lowercase = HTML tag.
- `key` tells React which list item is which.

### When a component runs again 🔁
- It runs, returns what to show, and finishes. It does not loop.
- It runs again when something it remembers changes.
- React never spots a change by itself. Something always tells it.
- `useState` remembers a value inside a component. (To be taught again with the login form.)

### React Query (`useQuery`) 🔁
Picture an **assistant with a notebook**. The notebook's real name is the **cache**.

- `useQuery` means "what does the notebook say right now?", not "go and fetch".
- It is a library, not a separate program. The **browser** waits for the reply.

**What happens**
1. The component runs. The notebook is blank, so React Query calls `queryFn` and answers "still waiting".
2. The component returns "Loading…" and exits.
3. The reply arrives. React Query saves it in the notebook and tells React.
4. The component runs again. The same line now finds the data. The code did not change, the notebook did.

**Syntax**
```ts
const venues = useQuery({
  queryKey: ["venues"],
  queryFn: () => apiGet("/venues", z.array(venueSchema)),
});
```
- `venues` is an object about the request, **not** the list. The list is `venues.data`.
- Also inside it: `isPending`, `isError`, `refetch()`.
- A page needs four situations: loading, error, empty, data.

**`queryKey`**: the name the result is saved under, like a dict key
- Not an address. Only `queryFn` knows where to go.
- Same key = shared result. Different data needs a different key.
- It is a list so the name can have parts: `["bookings", 42]`.
- Refreshing `["bookings"]` refreshes everything that starts with it. Text like `"bookings-42"` keeps data apart too, but cannot be matched by its first part.

**`queryFn`**: how to get the data
- We hand the function over, React Query runs it when needed. That is why there is `() =>`.
- Any function works if it **returns the data** and **throws when it fails**.
- It must only read. It can run again at any time. For actions like buying, use `useMutation`.
- It runs again when: the page opens, you return to the tab, the internet reconnects, or we ask.

**Is the notebook safe?**
- Each browser has its own, so other users cannot read yours. Keys are never sent to the server.
- Exception: two people sharing one tab. Clear the notebook on logout.
- The real protection is on the server: work out who is asking from their login, never from an ID they send.

## 10. Vite
- Handles the **frontend** only. It never touches Express's code.
- Translates TypeScript and JSX into JavaScript.
- Lets the browser use installed packages and short import paths.
- Updates the page when you save.
- Forwards `/api` requests to Express during development.
- `npm run build` makes the finished files. Vite is not used on the live site.
- It removes types **without checking** them. `npm run typecheck` checks.

## 11. The whole journey
1. You open the page. Vite delivers the React code.
2. `VenuesPage` runs. `useQuery` starts the request. The page shows "Loading venues…".
3. `apiGet` calls `fetch("/api/venues")`. Vite forwards it to Express.
4. `app.ts` sends it to `routes.ts`.
5. Drizzle turns the query into SQL. PostgreSQL returns the rows.
6. `res.json(rows)` sends them back as JSON.
7. `res.ok` is checked, then Zod checks the data.
8. React Query saves it and tells React. `VenuesPage` runs again and shows the cards.

If something fails: route throws → `errorHandler` sends a 500 → `res.ok` is false → `apiGet` throws → page shows "Could not load venues."

## 12. Debugging habits
- Check one link of the chain at a time: page → Vite → Express → PostgreSQL.
- Open http://localhost:3000/api/venues to skip the page and ask Express directly.
- Ask: what does this actually prove, and when was it true?

---

# Part 2: Progress tracker

A concept counts as **demonstrated** only after the developer explained it, predicted a result correctly, or used it in code.

## Demonstrated
- **Table columns**: chose `text` + not null for a floor column, because of values like "Ground". In words; not yet written in Drizzle.
- **Generating migrations**: predicted that nothing is generated when nothing changed, then confirmed it.
- **Server-side authorization**: explained why hiding a button is not enough.
- **fetch and HTTP errors**: knew that on a 500 our `if` throws, not `fetch`.
- **Roles of the main tools**: React for the frontend, Express makes the backend easier, Vite handles the frontend.
- **Server file structure**: worked out that `app.ts` imports `routes.ts`, and found where errors go.
- **Purpose of Zod**: summed up as a library for types and checks.
- **Component runs and exits while a request is in progress**: said in own words. Correction needed: the browser waits, React Query is not a separate process.

## Go over again
- **Ports**: thought the page would survive stopping Vite.
- **await**: missed that a database query needs it.
- **When a component re-runs, and who waits for a request**: asked several times; much clearer after the notebook picture.
- **useState**: the counter example did not work. Teach it with the login form instead.
- **Middleware**: see `loadUser` and `requireLogin` in `server/src/middleware/auth.ts` for real examples.

## Not covered properly yet
- **Double booking** (introduced 2026-12-26): why checking first and saving after is not enough when two people act at once, and how an exclusion constraint in PostgreSQL solves it.
- **Transactions and row locks** (used in `decideBooking`): several steps that succeed or fail together, and making others wait their turn.
- **Ledger** (introduced 2026-12-27): why the wallet keeps a history that only grows, next to the balance. See `server/src/modules/wallet/wallet.ts`.
- **Conditional update** (introduced 2026-12-27): `UPDATE ... WHERE checked_in_at IS NULL` lets a pass in only once, even with two gates. See `server/src/modules/passes/gate.ts`.
- **Database snapshot** (introduced 2026-12-28): why the dashboard reads all its numbers in one "repeatable read" transaction. See `server/src/modules/dashboard/dashboard.ts`.
- **Shared and exclusive locks** (introduced 2026-12-28): `FOR SHARE` and `FOR UPDATE` on the settings row, so a request cannot slip in while an admin switches. See `server/src/modules/bookings/bookings.ts`.
- **Money and goods in one transaction** (introduced 2026-12-28): a paid pass and its payment are saved together or not at all. See `getPass` in `server/src/modules/passes/passes.ts`.
- **Append-only log and triggers** (introduced 2026-12-29): PostgreSQL runs a small function before a change and can refuse it, so nobody can rewrite history. See `server/drizzle/0032_activity.sql`.
- **Request context** (introduced 2026-12-29): `AsyncLocalStorage`, like Python's `contextvars`, remembers who is asking. See `server/src/modules/activity/record.ts`.
- **Reading instead of copying** (introduced 2026-12-29): the bell chooses lines from the activity log when someone looks, instead of saving a copy for each person. See `server/src/modules/updates/updates.ts`.
- **Soft delete** (introduced 2026-12-30, their own idea): marking a row as removed instead of deleting it, so rows that point to it stay valid. See `removePeople` in `server/src/modules/roles/members.ts`.
- **Generics** (`apiGet<T>` in `client/src/lib/api.ts`): `T` is worked out from the schema that is passed in, so the result has the right type without writing it.
- **Adding to a library's type**: `middleware/auth.ts` tells TypeScript that every Express request may carry `user`.
- **Waiting for an answer from a popup**: `useConfirm` gives back a promise that finishes when someone presses a button.
- **Money as whole paise**: decimals such as 80.10 are not exact, in JavaScript or in Python.
- Environment settings (`env.ts`), the connection pool, Docker, Tailwind

## Next
1. First Git commit
2. Login: password hashing, forms and `useState`, writing middleware, cookies and sessions

Later: transactions, row locks, isolation levels, indexing in depth.
