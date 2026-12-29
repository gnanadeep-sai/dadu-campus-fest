-- An ordinary role, like coordinator: admins can change or delete it. If someone already made one
-- with this name, it is left as it is, apart from the one permission.
INSERT INTO "roles" ("name", "can_check_in_guests") VALUES ('security', true)
ON CONFLICT (lower("name")) DO UPDATE SET "can_check_in_guests" = true;
