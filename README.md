# Campus Fest

One platform for running a multi-day campus fest. Built for the DADU Hackathon, 2nd Semester 2026-27.

**Status:** in development. Google and demo login, roles, members, room booking, the wallet, events, guest requests with an emailed QR, QR passes, check-in and the live admin dashboard work.

## Run it locally

You need Node.js 26 and Docker Desktop (running).

```sh
npm install
cp .env.example .env
npm run db:up
npm run db:migrate
npm run db:seed
npm run dev
```

Open http://localhost:5173.

Google login needs `GOOGLE_CLIENT_ID` in `.env`. Put your Google email in `ADMIN_EMAILS` to become an admin, restart, then sign in.

To see a fest in full swing, run `npm run db:simulate` in place of the seed. **It empties the local database first**, then fills it with about 1,200 made-up people, a finished first day and a second day that is on now.

To try every role without a Google account, set `DEMO_LOGIN=on` in `.env` and use the demo buttons on the login page.

Run the tests with `npm test` (the database must be running).

## Documents

- [Pitch video, five minutes](pitch/campus-fest-pitch-small.mp4)
- [Architecture](docs/architecture.md)
- [Security and failure note](docs/security.md)
- [Putting it online](docs/deployment.md)
- [AI usage disclosure](docs/ai-usage.md)

## AI disclosure

This project is built with Claude Code. The workflow and review steps are in [docs/ai-usage.md](docs/ai-usage.md), and every prompt is in [docs/prompts.md](docs/prompts.md).

Chat links:

- [Claude Code session 1](https://claude.ai/code/cshk_01VFtPgGEJZxtuL8ip6mEtJy5uga2WvZN6qNRkLgwyzhx9)
- [Claude Code session 2](https://claude.ai/code/cshk_01VFtPgG9tQoPHhjA82s5jds6RZtLqQ9uVuYWcZ467qpsa)
- [Claude Code session 3](https://claude.ai/code/cshk_01VFtPgEjQV2qUqCujwWv7mTA32eWij1auvzezQbovApyf)
