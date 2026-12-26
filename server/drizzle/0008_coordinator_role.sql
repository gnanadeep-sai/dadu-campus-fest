-- Not built in: our code does not depend on it, so an admin may rename or delete it.
INSERT INTO "roles" ("name", "can_get_passes", "can_use_wallet", "can_approve_bookings") VALUES ('coordinator', true, true, true);
