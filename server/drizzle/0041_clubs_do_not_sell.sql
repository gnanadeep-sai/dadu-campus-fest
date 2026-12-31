-- Clubs earn only from passes for their events, so they no longer have a stall (decided 2026-12-30).
-- What they were already paid stays in everyone's history.
UPDATE "roles" SET "can_redeem_coupons" = false WHERE "name" = 'club';
