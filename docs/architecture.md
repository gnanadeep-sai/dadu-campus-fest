# Architecture

```mermaid
flowchart LR
  B[React client] -->|/api JSON| E[Express API]
  E -->|Drizzle| P[(PostgreSQL)]
```

In development Vite serves the client and forwards `/api` to Express. In production Express will serve the built client, so both share one origin.

## Built so far

`venues`: id (uuid), name (unique ignoring case; also says where it is), capacity (check: > 0).

## Planned schema

| Table | Key rules |
|---|---|
| users | unique lowercase email; role; clubs and vendors need admin activation |
| sessions | hashed token, expiry |
| bookings | end > start; approved bookings for a venue cannot overlap |
| events | one per booking; time and venue come from the booking |
| wallets | one per user; balance >= 0 |
| wallet_transactions | append-only; unique wallet + idempotency key |
| coupons | redeemable by exactly one of a vendor or an event; single use |
| guests | unique event + email; invitation token stored hashed |
| passes | held by exactly one of a guest or a student; checked in once |
| audit_log | append-only |

## Decisions

| Decision | Reason |
|---|---|
| One Express app, no microservices | One developer; simple to deploy and debug |
| Shared Zod schemas | Runtime validation and types come from one definition |
| Exclusion constraint for bookings (planned) | PostgreSQL rejects overlaps even when approvals arrive together |
| Server-side sessions, not JWTs (planned) | Logout and suspension take effect immediately |
| Conditional updates for redemption (planned) | Only one simultaneous scan can succeed |
