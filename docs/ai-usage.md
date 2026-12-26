# AI usage disclosure

Tool: Claude Code (Claude Opus 5.6), in the Claude desktop app.

Workflow: the developer sets requirements and approves plans; the AI proposes, implements and tests one feature at a time, and explains it. Key logic (booking approval, wallet debit, coupon redemption, QR verification) is intended to be written by the developer with AI guidance; each entry below records what actually happened.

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

## Chat links
To be added by the developer.
