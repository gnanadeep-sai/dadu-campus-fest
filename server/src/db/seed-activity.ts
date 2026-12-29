import { sql } from "drizzle-orm";
import { db } from "./index";

const range = sql`to_char(b.starts_at at time zone 'Asia/Kolkata', 'FMDD Mon, FMHH12:MI am') || ' – ' || to_char(b.ends_at at time zone 'Asia/Kolkata', 'FMDD Mon, FMHH12:MI am')`;

// Writes what already happened into the log, from the other tables. Only what is older than the
// first line in the log, so running it again adds nothing twice.
export async function fillActivity(): Promise<number> {
  const { rowCount } = await db.execute(sql`
    with past (at, action, actor, person, event, venue, amount, details) as (
      select created_at, 'wallet.coupon', user_id, null::uuid, null::uuid, null::uuid, amount_paise, null::text
        from wallet_transactions where kind = 'coupon'
      union all
      select created_at, 'wallet.pay', user_id, seller_id, null, null, -amount_paise, concat_ws(' · ', '#' || upper(left(id::text, 4)), note)
        from wallet_transactions where kind = 'payment' and event_id is null
      union all
      select created_at, 'wallet.refund', seller_id, user_id, event_id, null, amount_paise, case when event_id is null then note else 'Event pass' end
        from wallet_transactions where kind = 'refund'
      union all
      -- Passes bought together are one line. A free pass for a private event was given by the club.
      select min(p.created_at),
        case when e.visibility = 'private' and e.price_paise = 0 then 'passes.give' else 'passes.get' end,
        case when e.visibility = 'private' and e.price_paise = 0 then e.organiser_id else p.user_id end,
        case when e.visibility = 'private' and e.price_paise = 0 then p.user_id else e.organiser_id end,
        e.id, null, -sum(w.amount_paise)::int, count(*) || case when count(*) = 1 then ' pass' else ' passes' end
        from passes p join events e on e.id = p.event_id left join wallet_transactions w on w.id = p.payment_id
        group by e.id, p.user_id, p.request_key
      union all
      select checked_in_at, 'passes.scan', checked_in_by, user_id, event_id, null, null, null from passes where checked_in_at is not null
      union all
      select scanned_at, 'gate.' || direction, scanned_by, user_id, null, null, null, null from gate_scans
      union all
      select created_at, 'events.add', organiser_id, null, id, null, null, null from events
      union all
      select b.created_at, 'rooms.request', b.requested_by, null, b.event_id, b.venue_id, null, ${range} from bookings b where b.status <> 'blocked'
      union all
      select b.decided_at, case b.status when 'approved' then 'rooms.approve' else 'rooms.reject' end, b.decided_by, b.requested_by, b.event_id, b.venue_id, null,
        concat_ws(' · ', ${range}, b.rejection_reason) from bookings b where b.status in ('approved', 'rejected')
      union all
      select g.asked_at, 'guests.ask', e.organiser_id, null, e.id, null, null, g.name || ' · ' || g.reason from guests g join events e on e.id = g.event_id
      union all
      select g.decided_at, case g.status when 'approved' then 'guests.approve' else 'guests.reject' end, g.decided_by, e.organiser_id, e.id, null, null,
        concat_ws(' · ', g.name, g.rejection_reason) from guests g join events e on e.id = g.event_id where g.decided_by is not null
      union all
      select arrived_at, 'gate.in', let_in_by, null, event_id, null, null, 'Guest: ' || name from guests where arrived_at is not null
    )
    insert into activity (at, action, actor_id, actor_name, actor_role, person_id, person_name, event_id, event_name, venue_id, venue_name, amount_paise, details, made_up)
    select past.at, past.action, a.id, coalesce(a.display_name, a.email), r.name, p.id, coalesce(p.display_name, p.email), e.id, e.name, v.id, v.name, past.amount, past.details,
      not exists (select 1 from users where users.id in (a.id, p.id, e.organiser_id) and users.email not ilike '%@example.com')
    from past
      join users a on a.id = past.actor
      join roles r on r.id = a.role_id
      left join users p on p.id = past.person and p.id <> a.id
      left join events e on e.id = past.event
      left join venues v on v.id = past.venue
    where past.at < least(now(), (select min(at) from activity))
    order by past.at`);
  return rowCount ?? 0;
}
