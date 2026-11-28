// =============================================================================
// Database keep-alive ping (X5)
// -----------------------------------------------------------------------------
// Run from the project root:
//   npm run db:ping
//
// Supabase's free plan pauses a project after about a week without database
// activity. This script records a heartbeat in the keep_alive table (migration
// 005) so the database always has recent activity. On the school server it runs
// once a day from cron through deploy/keep-alive.sh, which deploy/deploy.sh
// installs automatically.
//
// Exit code 0 = ping recorded, 1 = failed (the reason is printed). Network
// problems are retried a few times before giving up.
//
// If every attempt fails with an error like "tenant or user not found", the
// project has probably already been paused: restore it from the Supabase
// dashboard (Project -> Restore). Upgrading to Supabase Pro removes pausing
// entirely, after which this job is harmless but no longer needed.
// =============================================================================

const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env"), quiet: true });

const db = require("../config/db");
const { nowOnCampus } = require("../utils/dates");

const ATTEMPTS = 3;
const RETRY_DELAY_MS = 20 * 1000;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// One heartbeat: bump the single keep_alive row and return its new values
async function ping() {
    const { rows } = await db.query(
        `UPDATE keep_alive
            SET "Last_Ping" = now(), "Ping_Count" = "Ping_Count" + 1
          WHERE "ID" = 1
      RETURNING "Ping_Count"`
    );
    if (rows.length === 0) {
        // Table exists but the row is missing (someone deleted it): put it back
        await db.query(`INSERT INTO keep_alive ("ID", "Ping_Count") VALUES (1, 1)`);
        return 1;
    }
    return rows[0].Ping_Count;
}

async function main() {
    const env = process.env.DB_ENVIRONMENT || "live";
    const stamp = () => {
        const { date, time } = nowOnCampus();
        return `[${date} ${time}]`;
    };

    for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
        try {
            const count = await ping();
            console.log(`${stamp()} Keep-alive OK (${env} database, ping #${count}).`);
            return 0;
        } catch (err) {
            // Missing table: retrying will not help
            if (err.code === "42P01") {
                console.error(`${stamp()} Keep-alive FAILED: the keep_alive table does not exist. Run "npm run db:migrate".`);
                return 1;
            }
            console.error(`${stamp()} Keep-alive attempt ${attempt}/${ATTEMPTS} failed: ${err.message}`);
            if (attempt < ATTEMPTS) await sleep(RETRY_DELAY_MS);
        }
    }

    console.error(
        `${stamp()} Keep-alive FAILED after ${ATTEMPTS} attempts. If the Supabase project is paused, ` +
        "restore it from the Supabase dashboard."
    );
    return 1;
}

main()
    .then((code) => { process.exitCode = code; })
    .finally(() => db.end());
