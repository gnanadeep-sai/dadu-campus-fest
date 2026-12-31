# Checklist: try the whole site by hand

Put an `x` between the brackets when something works: `[x]`. Write what went wrong right below the line.

**Before you start**
- Use two windows: a normal one and a private (incognito) one. Then you can be two people at once, such as the club and the admin.
- Use the demo buttons on the sign-in page. For guests, use emails ending in `@example.com`.
- Follow the order. Each part uses what the part before it made.
- **P** means: look at it on a phone size too (F12, then the phone icon).
- **New** means: changed on 30 December, so look twice.

## 1. Signing in
- [ ] Each of the 7 demo buttons signs in, and the menu fits the role
- [ ] Google sign-in works with your own account
- [ ] The first sign-in of a new person asks for a name, and nothing else opens before that
- [ ] A name with a number or a symbol is refused
- [ ] An email that nobody added, and that is not a BITS one, is refused
- [ ] Sign out works, and Back does not bring the page back
- [ ] An address that does not exist shows the message, then goes home after 4 seconds

## 2. Menu and look (any role) New, P
- [ ] The sidebar shows the right pages and marks the open one
- [ ] The account button reacts when you point at it
- [ ] Profile, Theme and Sign out open beside the sidebar
- [ ] Light, Dark and System all work, and every page can be read in dark
- [ ] The bell opens and its number disappears after you read it
- [ ] Escape and a click outside close the small menus
- [ ] Make the window narrower: small sidebar, then the bar at the bottom
- [ ] No page scrolls sideways, and no text is cut or overlaps

## 3. Club: events
- [ ] Profile: add one or two contact numbers
- [ ] Add a public, paid event for up to 4 people per pass
- [ ] Add a private, free event, and add the demo student by email
- [ ] Type something in the form and click outside: it asks before throwing it away
- [ ] Without any contact number, a public event is refused
- [ ] The letters left are counted, and typing stops at the limit
- [ ] Edit the event: name, description, price
- [ ] "Getting ready" ticks off what is done
- [ ] Share: the link opens in a private window without signing in, and hides phone numbers there
- [ ] Set a limit for passes and a limit per person
- [ ] Stop passes, then start them again
- [ ] Add a helper by email

## 4. Room booking P
- [ ] Club: search a room, jump to a day, press a room to see its bookings
- [ ] Club: press "Request a room", or a free time in the calendar, and send a request
- [ ] Club: the request is under My requests, and can be cancelled. Then send it again
- [ ] Coordinator: the request is under Requests. Give it a priority, and set one by hand
- [ ] Coordinator: reject one with a reason. The club sees the reason
- [ ] Coordinator: Allot, Find a plan, look at the draft, then approve it
- [ ] The club gets news in the bell, and the event now shows its room
- [ ] Coordinator: Decided. Move a booking, then delete one with a reason
- [ ] No room yet: shows events with passes but no room, with contact numbers
- [ ] The demo admin asks for a room and tries to approve it: refused

## 5. Admin: rooms and settings
- [ ] Add a room, change its size, delete it
- [ ] Add rooms with a CSV (`name,capacity`), with one wrong line in it
- [ ] Block a room for a time. The calendar shows it, and nobody can book it. Then unblock it
- [ ] Block a time that has a booking: it warns before cancelling it
- [ ] Booking settings: change the hours, stop new requests, start them again
- [ ] Switching to normal requests is refused while some are waiting
- [ ] After every request is decided: switch to normal, ask for one exact room, approve with a note. Then switch back

## 6. Student: events and passes P
- [ ] Home: the balance is as tall as "My passes" beside it (New)
- [ ] Events: search, Free, Passes left, and each day
- [ ] Open an event, and go on with the arrows and the arrow keys. They turn grey at both ends
- [ ] Get a pass for a free event
- [ ] Buy a paid pass: a short press does nothing, holding pays
- [ ] Buy several at once. Going over the limit per person is refused
- [ ] Without enough balance, it offers to buy coupons
- [ ] My passes: show the QR, and move between several passes
- [ ] You see the private event you were added to. Another account does not
- [ ] While passes are stopped, you cannot get one

## 7. Wallet and stalls P
- [ ] Buy coupons. Less than ₹1 or more than ₹5,000 is refused
- [ ] A balance above ₹10,000 is refused
- [ ] Vendor: open Sales. The QR and the 4 digits are there
- [ ] Student: pay with the 4 digits, by scanning, and from the list of stalls
- [ ] Paying more than the balance is refused
- [ ] Vendor: the payment appears within a few seconds, with the same number as on the student's screen
- [ ] Anywhere: every button and row gets slightly darker while you press it (New)
- [ ] Club: there is no Sales page in the menu, and no club in the list of stalls (New)
- [ ] Vendor: "Total sales" is closed, and a click opens it (New)
- [ ] Vendor: search the payments by name, note, number and amount (New)
- [ ] Vendor: add a note to a payment, open it with "See note", edit it, and empty it to remove it. The buyer does not see it (New)
- [ ] Vendor: refund it. The student gets the money back, and it cannot be refunded twice
- [ ] Vendor: stop payments. The student sees Closed
- [ ] Vendor: Print shows only the QR, on white
- [ ] Wallet, History: every payment, coupon and refund is there, and the balance is right

## 8. Checking in at an event
The event needs a room first. Every scanner also has a box to type the code.
- [ ] Club: Scan passes, then scan or type the student's code. It says to let them in
- [ ] The same pass again: refused, with who used it and when
- [ ] A pass for another event: refused
- [ ] The helper can scan this event, but not others
- [ ] The numbers of people let in go up
- [ ] Club: refund an unused pass. The money goes back
- [ ] A used pass cannot be refunded

## 9. Guests from outside
- [ ] Club: ask for a guest, with a reason, link, needs and email
- [ ] Admin: Gate, Guests: approve one, reject one with a reason
- [ ] Club: sees both answers, changes the rejected one and asks again
- [ ] Admin: Copy link. It opens the guest's pass without signing in
- [ ] Admin: revoke a QR. The guest's link says so
- [ ] Emails to guests do not go out yet, because Brevo is not set up

## 10. Main gate P
- [ ] Attendee: the gate pass opens from the home page
- [ ] Security: sees only the two big signs
- [ ] Entry with the attendee's QR: a green OK
- [ ] Entry again: NOT ALLOWED, Exit not scanned
- [ ] Exit, then Exit again: NOT ALLOWED, Entry not scanned
- [ ] Entry with a wrong code: NOT ALLOWED
- [ ] A guest's QR works once
- [ ] Admin: give a made-up attendee entry times (demo accounts may be reset at sign-in). Outside them, entry is refused
- [ ] Admin: Gate, History shows guests and attendees

## 11. Admin: people, log, dashboard
- [ ] Add people by typing emails, and with a CSV (`mail,role`)
- [ ] Search, filter by role, change the role of several people at once
- [ ] Correct a name, change entry times
- [ ] Remove someone: they cannot sign in, and their history keeps their name. Add them again
- [ ] Roles: make a role, switch a permission on, delete the role
- [ ] **Go through the permissions of every role once** (you asked me to remind you)
- [ ] Log: search, filter, press a name. Your last actions are there, also refused ones
- [ ] Dashboard: the numbers change by themselves, and each opens the right page
- [ ] Dashboard: "Top stalls" has only vendors, "Top clubs" only clubs, and a row opens their sales in the log (New)
- [ ] Announce something to everyone, and to one role only. Only the right people get it
- [ ] Remove an announcement: it is gone from the bell too
- [ ] Club: announce to people with a pass for its event

## 12. Trying to break it
- [ ] Pay from two windows at the same time with money for only one: only one works
- [ ] As a student, open `/members`, `/log` and `/venues`. None of them opens
- [ ] As a club, open the event page of another club by its address: not found
- [ ] Turn the internet off or stop the server: pages say so, and recover later
- [ ] Reload in the middle of something: nothing is paid or sent twice
- [ ] Cancel an event with paid passes: everyone gets their money back

## 13. Only possible once it is online, or with real things
- [ ] Scan all four kinds of QR with a real phone: stall, pass, gate pass, guest
- [ ] Open the site on an iPhone (Safari) and an Android phone (Chrome)
- [ ] A shared event link opens from WhatsApp
- [ ] Google sign-in works on the real address
- [ ] A real email reaches a guest, if Brevo is set up
- [ ] Print the QR of a stall on paper and scan it
