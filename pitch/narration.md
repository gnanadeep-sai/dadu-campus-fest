# Campus Fest: narration for the 5:00 pitch

Total words: 496

## 1. Chaos (0:00 to 0:25, 46 words)

Picture the week before the fest.  
Room requests in one chat.  
Payments in another.  
The guest list in a spreadsheet. Three versions of it.  
Two clubs want the same hall.  
And nobody can say what is happening right now.  
There has to be a better way.  

*Delivery: Quiet and close, a little tired. Leave a clear pause before the last line.*

## 2. Reveal (0:25 to 0:45, 33 words)

This is Campus Fest.  
One platform for everyone who attends, organises, sells, or runs the fest.  
What you see here is a simulated fest, with made-up people.  
The platform behind it is real.  

*Delivery: Come in with energy right after the music hits. Smile.*

## 3. Rooms (0:45 to 1:35, 92 words)

Let's start with rooms.  
Usually, clubs fight over slots.  
Here, each club says what it can accept.  
How long. How early. How late. Which rooms it prefers.  
Then a coordinator takes over.  
They set priorities.  
They fix one booking by hand.  
And they press: Find a plan.  
The platform tries many plans, and keeps the best one it finds.  
It moves clubs only to times and rooms they said they accept.  
The timeline fills up. No clashes.  
But nothing is booked yet.  
A person checks the draft, and a person approves it.  

*Delivery: Explain it like a clever trick you are proud of. Pause after "Find a plan".*

## 4. Money and passes (1:35 to 2:20, 73 words)

Now, lunch.  
A student scans the stall's code, types the price, and holds to pay.  
The stall sees it within seconds.  
No cash. No change. No screenshots to argue about.  
The same wallet buys event passes.  
Pick an event. Hold to pay.  
And the tick turns into your ticket.  
One pass, one QR, scanned once at the event.  
And if a club cancels an event before it starts, everyone who paid is refunded.  

*Delivery: Light and quick. Let the ticket moment breathe.*

## 5. Guests and gate (2:20 to 2:45, 37 words)

Guests from outside need a yes from an admin.  
Once approved, they get their own QR.  
At the main gate, it is scanned.  
Welcome in.  
Someone tries the same code again?  
Refused. And the gate sees why.  

*Delivery: Calm and firm. Short stop before "refused".*

## 6. Security and reliability (2:45 to 3:30, 71 words)

A fest is a crowd, so we tested one.  
Five hundred simulated people. One hundred passes. The same moment.  
Exactly one hundred were sold. Only those buyers paid.  
Double bookings are refused by PostgreSQL itself.  
A payment sent twice is charged once.  
A guest's QR admits once.  
And every refused attempt to change something is written to a log.  
The key rules hold in the database, not just on the screen.  

*Delivery: Slower and serious, no smile. Give every number its own space.*

## 7. Admin control (3:30 to 4:20, 90 words)

And above all of it: the admin.  
One live dashboard. Sales, rooms in use, people let in, decisions waiting.  
Change what a role may do, and it applies immediately.  
Give someone a new role, and their access changes with it.  
Block a room, with a reason everyone can see.  
Stop new room requests with one switch.  
Changed your mind about a guest? Revoke their QR before they arrive.  
And trace it all. Who did what, and when.  
A log nobody can edit in the app.  
That is control.  

*Delivery: The high point. Strong and steady, stress the verbs: change, block, stop, revoke, trace.*

## 8. Impact and next (4:20 to 5:00, 54 words)

The old way: chats, spreadsheets, and hope.  
The new way: one place, where every booking, payment and entry has a record.  
Next come photos for every event and stall.  
Paying with your fingerprint or face. Important alerts by email.  
And a campus map that shows every venue.  
Campus Fest.  
One platform.  
The whole fest.  

*Delivery: Warm and sure. Slow down for the last three sentences and stop.*

Everything in scene 6 was measured in a real run on 31 December 2026 (see `docs/ai-usage.md`).

## Credits

Music: Sascha Ende, ende.app (CC BY 4.0)
