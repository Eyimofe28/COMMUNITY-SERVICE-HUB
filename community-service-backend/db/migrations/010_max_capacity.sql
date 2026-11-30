-- 010: Admin-set maximum number of students per opportunity (default 150)
--
-- Faculty set "Max students" from 1 up to this maximum; leaving it empty now
-- means "up to the maximum" - the current maximum is stored as the event's own
-- capacity, so there is no unlimited event any more. If an admin later lowers
-- the maximum, events that already exist keep their capacity (registered
-- students are never pushed out); the new number applies to new and edited
-- opportunities. The column's CHECK (1-500, migration 004) stays as the
-- highest value an admin can choose.

INSERT INTO app_settings ("Key", "Value") VALUES ('max_capacity', '150')
ON CONFLICT ("Key") DO NOTHING;

-- Existing "no limit" opportunities now stop at the maximum
UPDATE opportunity SET "Capacity" = 150 WHERE "Capacity" IS NULL;
