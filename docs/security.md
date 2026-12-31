# Security and failure note

One page on fraud, many people acting at once, crowds, and lost connections. Details are in [architecture.md](architecture.md).

## Fraud

- **Signing in:** Google confirms who someone is; we store no passwords. The browser gets a random code in a cookie that scripts cannot read, and the database keeps only its hash.
- **Permissions** are checked on the server for every request, so a change of role counts immediately. Nobody can approve their own room request.
- **Forged coupons:** a coupon is not a code that can be copied. It is money added to a balance on the server, and every change of a balance is a line in the wallet history. Payments are a mock, with no real money.
- **Forged passes:** each QR is a random code with 30¹² possibilities. An event pass or a guest's QR lets someone in once. A screenshot of it works only until the first scan.
- **Trace:** every action, and every refused attempt to change something, is in an activity log that nobody can edit or delete in the app.
- **Browser:** other websites cannot show our pages inside theirs, and only our own code and Google's sign-in may run.

## Many people at once

PostgreSQL keeps these rules, so they hold even if two requests arrive in the same moment.

- **Paying:** the wallet is locked during a payment, and a balance can never go below zero.
- **Repeated requests:** every purchase has a key made by the page. The same key is never charged twice.
- **Rooms:** the database refuses two approved bookings that overlap in one room.
- **Last passes:** requests for one event are handled one after the other.

## Crowds

Measured on 31 December 2026 on one computer, with a separate database of about 3,150 made-up people. The program that sent the requests ran on the same computer. A hosted server will differ.

| Test | Result |
|---|---|
| Reading pages, 600 requests a second | Half answered within 10 ms, 95% within 23 ms, no errors |
| Reading pages, 900 requests a second | Too many: about 670 a second were answered, half after more than 1.6 s, no errors |
| 300 people pay the same stall at once | All paid, 95% within 1.2 s |
| One person with ₹70 pays ₹50, 30 times at once | One payment went through |
| The same payment sent 20 times | Paid once |
| 1,000 people want the last 20 passes | Exactly 20 given out, the others told within 5 s; other people's wallets still opened, 95% within 0.5 s |

An open home page sends about 18 requests a minute, so 600 a second is roughly 2,000 people looking at it at once. Hidden tabs stop asking.

A flood is refused above 300 requests a minute for each person, or 1,000 for each address of people who are not signed in.

## Lost connections

- **While paying:** the person may not know if it worked. Trying again in the same window sends the same key, so it cannot be paid twice.
- **While reading:** pages ask again by themselves, then show a button to try again.
- **Halfway through a change:** payments, passes and bookings are saved completely or not at all.
- **Camera problems:** every QR can also be typed as a code.

## Known limits

- Scanning and paying need a connection. If the network fails at a gate, people cannot be checked in through the app.
- The request limits are kept in the memory of one server. Someone who skips the website and asks the server directly can invent addresses to avoid the limits for people who are not signed in.
- Free hosting sleeps when nobody visits, and has no backups that we set up.
