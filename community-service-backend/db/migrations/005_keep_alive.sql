-- 005: Keep-alive heartbeat (X5)
--
-- Supabase's free plan pauses a project after about a week with no database
-- activity, which takes the site offline until someone restores it from the
-- Supabase dashboard. A daily cron job on the school server (deploy/keep-alive.sh,
-- which runs `npm run db:ping`) updates this one-row table so the database
-- always has recent activity.
--
-- It also shows when the job last worked: open keep_alive in the Supabase
-- table editor and look at "Last_Ping".

CREATE TABLE keep_alive (
    "ID"         smallint PRIMARY KEY DEFAULT 1 CHECK ("ID" = 1),  -- only ever one row
    "Last_Ping"  timestamptz NOT NULL DEFAULT now(),
    "Ping_Count" bigint NOT NULL DEFAULT 0
);

INSERT INTO keep_alive ("ID") VALUES (1);

-- Same lock-down as every other table: backend-only access
ALTER TABLE keep_alive ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE keep_alive FROM anon, authenticated;
