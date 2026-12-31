# Visual audit of the interface, 30 December 2026

The running app was opened in a browser as every role, with difficult data (a 60-letter event name, one 50-letter word, three phone numbers, long descriptions). Each page was photographed and measured for overflow, cut text and contrast, then looked at. Popups, menus and states were opened too.

**Sizes:** 1920, 1366, 1024, 768, 375 and 320 px wide. Light everywhere, dark on a selection.

**Severity:** Critical = something cannot be used. High = clearly broken. Medium = noticeable. Low = detail.
**Scope:** shared = one change fixes it everywhere. Everything marked "Fixed" was looked at or measured again afterwards, unless it says otherwise.

## 1. Critical visual defects

| Where | Issue | Cause | Correction | Severity | Scope | State |
|---|---|---|---|---|---|---|
| `/venues`, `/event/:id` on phones, "More" menu | The menu opened mostly off the left edge, so "Cancel event", "Stop passes" and "Booking settings" could not be read | Panel fixed to the right side of a button that stands on the left | `Popover.tsx` moves a panel that would leave the screen | Critical | Shared | Fixed |
| `/` for admins on phones | "Needs you" boxes 132 px wider than the screen | Grid column without a limit, next to text that does not wrap | `grid-cols-1` in `DashboardPage.tsx`, `HomePage.tsx` | Critical | Local | Fixed |
| Top menu at 768 px | "People", "Log" and "Wallet" were outside the bar, with no hint | Too many links for the width | Tablets use the bottom bar (`BottomBar.tsx`). Later that day the menu on computers became a sidebar (`Sidebar.tsx`) | High | Shared | Fixed |

## 2. Spacing, padding and alignment

| Where | Issue | Cause | Correction | Severity | Scope | State |
|---|---|---|---|---|---|---|
| All page titles | Title and tabs jumped 4 to 8 px between pages | Height depended on having a button | One minimum height in `pageTitle` | Medium | Shared | Fixed |
| `/bookings/decided`, `/bookings/mine` | Columns shifted from row to row | Last column as wide as its buttons; two different grids | Same grid, minimum width for buttons | Medium | Local | Fixed |
| `/venues` calendar | Uneven rows, booking names not centred | Room column too narrow | Wider column, centred names (`Timeline.tsx`) | Medium | Local | Fixed |
| Event page, dashboard on phones | Numbers beside each other at different heights | Some labels took two lines | Smaller padding; labels grow (`Sum`, `Tile`) | Medium | Local | Fixed |
| Event page, guests, "No room yet" | A line ended in a lonely "·" before phone numbers | Separator before text that wraps | Phone numbers on their own line | Low | Local | Fixed |
| Pages with a scrolling list, on computers | Title, tabs and empty space took a quarter of a laptop screen | Title and tabs on separate lines | One line for title, tabs and buttons, less space around the page | Medium | Shared | Fixed later the same day |
| Phone number fields | Boxes only 4 px apart | Spacing meant for a label | 8 px (`PhoneFields.tsx`) | Low | Shared | Fixed |
| Back links | Arrow 4 px to the right of the title | Empty space inside the icon | Shared `backLink` | Low | Shared | Fixed |

## 3. Overlap and overflow

| Where | Issue | Cause | Correction | Severity | Scope | State |
|---|---|---|---|---|---|---|
| `/announcements`, dashboard on phones | Main button partly off the screen | Title row did not wrap | `pageTitle` wraps | High | Shared | Fixed |
| Lists in boxes | Scroll bar cut off the round corners | Scrolling part had square corners | Rounded in `panelScroll` | Medium | Shared | Fixed |
| Event page tabs on phones | The chosen tab stayed half hidden | Row did not follow | Scrolls to the open tab (`Tabs.tsx`, `EventPage.tsx`) | Medium | Shared | Fixed |
| "Your pass" on phones | "Done" was cut | QR too tall; room kept for arrows that were not there | Smaller QR, room only with several passes | Medium | Local | Fixed |
| `/main-gate/in` on laptops | A few pixels of scrolling | Camera too tall | 40% of the height (`QrCamera.tsx`) | Low | Shared | Fixed |
| Long forms (add an event, booking settings) | Scroll inside the popup on a 700 px high window | More fields than fit | Popups may now use 96% of the height; the rest is normal scrolling | Low | Shared | Accepted |

## 4. Typography

| Where | Issue | Cause | Correction | Severity | Scope | State |
|---|---|---|---|---|---|---|
| Every time | "pm" alone on the next line | Normal space | Space that does not break (`shared/src/times.ts`) | Medium | Shared | Fixed |
| Titles and texts | One short word on the last line | Browser default | `text-wrap: pretty`; browsers without it are unchanged | Low | Shared | Fixed |
| Pay and announcement popups | "(optional)" in bold, elsewhere light | Written differently | Same style | Low | Local | Fixed |

## 5. Sizes and proportions

| Where | Issue | Cause | Correction | Severity | Scope | State |
|---|---|---|---|---|---|---|
| Buttons beside page titles | Two text sizes | Set per page | Set once in `pageTitle` | Medium | Shared | Fixed |
| Filled and outlined buttons | 2 px difference in height | Only one had a border | Transparent border | Low | Shared | Fixed |
| Announcements, guests, bookings, events, sales | Nearly empty boxes as tall as the page | Boxes always filled the page | They fit their content; long lists still scroll | Medium | Local | Fixed |
| "Request a room" without events | Very wide popup for one sentence | Always the wide size | Wide only with the form | Low | Local | Fixed |

## 6. Differences between pages

| Where | Issue | Cause | Correction | Severity | Scope | State |
|---|---|---|---|---|---|---|
| Money section for admins | Titled "Wallet" or "Sales", unlike other sections | Title per page | "Money" | Low | Local | Fixed |
| Check-in page | "300 pax", elsewhere "300 people" | Old wording | "people" | Low | Local | Fixed |
| `/events/mine` | "Waiting" beside "Waiting for a room" | Two texts for one state | One badge with the full text | Low | Local | Fixed |
| Wallet that cannot load | Title and tabs disappeared | Returned before the title | Title stays | Medium | Local | Fixed |

## 7. Colour and hierarchy

| Where | Issue | Cause | Correction | Severity | Scope | State |
|---|---|---|---|---|---|---|
| Role dots | Admin and student had the same red | Six colours for seven roles | Nine different colours (`RoleDot.tsx`) | Medium | Shared | Fixed |
| `/roles`, number on the chosen role | Contrast 3.9, below 4.5 | Faint text on grey | Darker text | Medium | Local | Fixed |
| Scroll bars | Thick grey strips, worst in dark mode | Browser default | Thin, in our colours | Low | Shared | Fixed |

## 8. Icons and images

| Where | Issue | Cause | Correction | Severity | Scope | State |
|---|---|---|---|---|---|---|
| Drop-down fields | Browser arrow, elsewhere ours | Browser default | One arrow in `index.css` | Low | Shared | Fixed |
| "All roles" | "+" lower than its title | A letter, not an icon | Plus icon | Low | Local | Fixed |
| Members on phones | Role button without an arrow | Hidden on phones | Shown | Medium | Local | Fixed |

## 9. Interactive states

| Where | Issue | Cause | Correction | Severity | Scope | State |
|---|---|---|---|---|---|---|
| Everything, with a keyboard in dark mode | Black ring on a dark page, not visible | Browser default | Indigo ring for both modes | High | Shared | Fixed |
| Tabs with a keyboard | Ring ran through the letters | No space beside the text | Small space beside each tab | Low | Shared | Fixed |
| Text links in boxes | Small area to press | Only as high as the text | Taller area, same look | Low | Shared | Fixed |

## 10. Responsive

| Where | Issue | Cause | Correction | Severity | Scope | State |
|---|---|---|---|---|---|---|
| `/members` on phones | Uneven title row, "Search by nar" | Page arrows took the space | Arrows only below the list | Medium | Shared | Fixed |
| `/events/mine` on phones | Badge squeezed the names | Always beside each other | Badge below | Medium | Local | Fixed |
| Event popup, `/e/:id` on phones | Buttons in uneven rows | Free wrapping | Two columns, or full width | Low | Local | Fixed |
| Event page on phones | "More" alone on a second line | Four buttons with icons | No icons there on phones | Low | Local | Fixed |
| Bottom bar at 320 px | "Dashboard" touched the edge | Text too wide | Slightly smaller text | Low | Shared | Fixed |

## 11. Design system

- New shared styles in `components/styles.ts`: `dangerButton` and `backLink`. `pageTitle` now sets height, wrapping and button text size.
- Set once for the whole app in `index.css`: focus ring, scroll bars, drop-down arrow.
- **Left to do:** `CancelStep.tsx` and `DeleteStep.tsx` still have their own copy of the red button. They belong to the room-deletion work, which was not committed yet.

## 12. Order of importance

1. Menus and boxes that left the screen on phones and tablets (section 1). Done.
2. Buttons off the screen and the focus ring in dark mode (3, 9). Done.
3. Shared title height, button sizes and booking columns (2, 5). Done.
4. The details. Done, except the red button above.

## What was inspected

| Pages | Light | Dark | Popups and states opened |
|---|---|---|---|
| Sign in, choose a name, shared event, guest pass, not found | Yes | Partly | Wrong guest link |
| Home of all roles, dashboard | Yes | Partly | Bell, new announcement, "More" bar, cannot load |
| Events, my passes, my events, event page, check-in | Yes | Partly | Details, buy, pass, add, edit, discard, more, guests, helpers, announcements, no results, cannot load |
| Rooms, my requests, requests, allotment, decided, no room yet | Yes | Partly | Flexible request, cancel, reject, delete, by hand, draft plan, settings, block, add, edit and delete a room, cannot load |
| Wallet, sales | Yes | Partly | Buy coupons, pay (camera and price), refund, history, payments stopped, cannot load |
| Main gate, history, guests, gate pass | Yes | Partly | Not allowed, reject, revoke |
| Members, roles, log | Yes | Partly | Add, CSV, role list, selection, new role, filters, cannot load |
| Announcements, profile | Yes | Partly | Empty and with a long text |

## Not inspected

- The normal (not flexible) room request form, moving a booking, approving with a note, entry times and correcting a name.
- The open account menu, and the last step of paying a stall.
- Hover was not photographed for every button. Real phones, Safari and Firefox were not used.
