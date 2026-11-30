// =============================================================================
// Statistics demo data - DEVELOPMENT DATABASE ONLY
// -----------------------------------------------------------------------------
// Fills the dev database with realistic participation so the admin statistics
// dashboard has something to show: ~45 students (some transfer), 3 faculty and
// an approver, and opportunities across Fall 2025 - Spring 2027 with
// registrations, attendance and hours.
//
//   npm run db:demo-stats            add the demo data (replaces earlier demo data)
//   npm run db:demo-stats -- --remove  remove it again
//
// Everything it creates uses emails "demo.stats.*@mvsu.edu"; deleting those
// accounts removes their opportunities, registrations and attendance too
// (ON DELETE CASCADE). Refuses to run unless DB_ENVIRONMENT=development, so it
// can never touch the live database. Random numbers use a fixed seed, so every
// run produces the same data.
// =============================================================================

const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env"), quiet: true });

const db = require("../config/db");
const { hashPassword, generatePassword } = require("../utils/passwordPolicy");
const { todayOnCampus, addDays } = require("../utils/dates");

const EMAIL = (name) => `demo.stats.${name}@mvsu.edu`;
const PATTERN = "demo.stats.%@mvsu.edu";

// Small seeded random generator (mulberry32) - same data every run
function rng(seed) {
    return () => {
        seed |= 0;
        seed = (seed + 0x6d2b79f5) | 0;
        let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
const random = rng(2026);
const pick = (list) => list[Math.floor(random() * list.length)];
const between = (lo, hi) => lo + Math.floor(random() * (hi - lo + 1));

const FIRST = ["Ava", "Jalen", "Maya", "Isaiah", "Chloe", "Darius", "Nia", "Elijah", "Zoe", "Marcus", "Aaliyah", "Caleb",
    "Imani", "Jordan", "Kayla", "Malik", "Sydney", "Trey", "Brianna", "Xavier", "Destiny", "Andre", "Jasmine", "Tyler",
    "Morgan", "Devin", "Alexis", "Cameron", "Taylor", "Bryce", "Kennedy", "Omar", "Leah", "Jamal", "Riley", "Simone",
    "Terrence", "Asia", "Noah", "Kiara", "Quinton", "Erin", "Victor", "Gabrielle", "Reggie"];
const LAST = ["Brooks", "Carter", "Davis", "Ellis", "Foster", "Grant", "Harris", "Irving", "Jackson", "King", "Lewis", "Mitchell",
    "Nelson", "Owens", "Parker", "Reed", "Sanders", "Turner", "Walker", "Young", "Bell", "Coleman", "Dixon", "Hayes"];

// Opportunity templates per type (title, location, length in hours)
const TEMPLATES = {
    tutoring: [["Reading Buddies Tutoring", "Greenwood Elementary", 2], ["Math Homework Help", "MVSU Library", 2], ["STEM Saturday Mentoring", "Science Building", 3]],
    environment: [["Campus Cleanup Day", "Main Quad", 3], ["Community Garden Planting", "Itta Bena Garden", 3], ["Riverbank Litter Pickup", "Riverside Park", 2.5]],
    campus: [["Dorm Move-In Help", "Residence Halls", 4], ["Campus Facilities Refresh", "Student Union", 3]],
    food: [["Food Pantry Shift", "Delta Food Pantry", 3], ["Canned Food Drive Sorting", "Student Union", 2], ["Community Meal Service", "Mt. Olive Church", 2.5]],
    health: [["Blood Drive Volunteers", "Health Center", 4], ["Wellness Fair Helpers", "Gymnasium", 3]],
    outreach: [["Senior Center Visit", "Leflore Senior Center", 2], ["Youth Mentoring Night", "Boys & Girls Club", 2.5], ["Habitat Build Day", "Greenwood", 6]],
    events: [["Homecoming Ushers", "Rice-Totten Stadium", 3], ["Career Fair Registration Desk", "Student Union", 4]],
    other: [["Library Book Drive", "MVSU Library", 2]],
};
const TYPES = Object.keys(TEMPLATES);

// Semesters to fill: [start date, end date, number of opportunities]
const SEMESTERS = [
    ["2025-08-25", "2025-12-05", 10], // Fall 2025
    ["2026-01-15", "2026-05-08", 14], // Spring 2026
    ["2026-06-05", "2026-07-25", 5],  // Summer 2026
    ["2026-08-24", "2026-12-11", 16], // Fall 2026 (some still upcoming)
    ["2027-01-20", "2027-03-12", 3],  // Spring 2027 (upcoming)
];

async function removeDemo(client) {
    const { rowCount } = await client.query('DELETE FROM users WHERE "Email" LIKE $1', [PATTERN]);
    return rowCount;
}

async function main() {
    if (process.env.DB_ENVIRONMENT !== "development") {
        console.log("Refusing to run: DB_ENVIRONMENT is not 'development' in community-service-backend/.env.");
        console.log("This script is for the development database only.");
        process.exitCode = 1;
        return;
    }

    const client = await db.connect();
    try {
        await client.query("BEGIN");
        const removed = await removeDemo(client);
        if (process.argv.includes("--remove")) {
            await client.query("COMMIT");
            console.log(`Removed ${removed} demo accounts (and their opportunities, registrations and attendance).`);
            return;
        }

        // One shared password hash (these accounts are not meant to log in)
        const hash = await hashPassword(generatePassword());
        const today = todayOnCampus();

        const addUser = async (key, first, last, role, status = "approved") => {
            const { rows } = await client.query(
                `INSERT INTO users ("First_Name", "Last_Name", "Email", "Password_Hash", "Role", "Account_Status")
                 VALUES ($1, $2, $3, $4, $5, $6) RETURNING "User_ID"`,
                [first, last, EMAIL(key), hash, role, status]
            );
            return rows[0].User_ID;
        };

        // ---- Faculty (+ one approver) ----
        const faculty = [];
        for (const [key, first, last, dept] of [
            ["faculty1", "Renee", "Whitfield", "Education"],
            ["faculty2", "Gerald", "Ambrose", "Biology"],
            ["faculty3", "Lorna", "Pickett", "Social Work"],
        ]) {
            const id = await addUser(key, first, last, "faculty");
            await client.query('INSERT INTO faculty ("User_ID", "Faculty_Dept", "Approver") VALUES ($1, $2, false)', [id, dept]);
            faculty.push({ id, name: `${first} ${last}` });
        }
        const approverId = await addUser("approver", "Harold", "Benning", "faculty");
        await client.query('INSERT INTO faculty ("User_ID", "Faculty_Dept", "Approver") VALUES ($1, $2, true)', [approverId, "Community Engagement"]);

        // ---- Students: engagement level decides how often they take part ----
        const students = [];
        for (let i = 0; i < 45; i++) {
            const transfer = i % 6 === 0 ? "confirmed" : i === 7 || i === 19 ? "pending" : "none";
            const id = await addUser(`student${i + 1}`, FIRST[i % FIRST.length], LAST[(i * 7) % LAST.length], "student");
            await client.query('INSERT INTO student ("User_ID", "Transfer_Status") VALUES ($1, $2)', [id, transfer]);
            // A spread: 6 never take part, ~12 very involved (most meet their
            // requirement), the rest occasional to regular
            const engagement = i < 6 ? 0 : i < 18 ? 0.8 + random() * 0.15 : 0.08 + random() * 0.5;
            students.push({ id, engagement, hours: 0 });
        }
        // Two sign-ups waiting for approval (shows under "Needs attention")
        for (const n of [1, 2]) {
            const id = await addUser(`pending${n}`, pick(FIRST), pick(LAST), "student", "pending");
            await client.query('INSERT INTO student ("User_ID") VALUES ($1)', [id]);
        }

        // ---- Opportunities with registrations and attendance ----
        let opportunities = 0, registrations = 0, attendanceRows = 0;
        for (const [start, end, count] of SEMESTERS) {
            const span = (new Date(end) - new Date(start)) / 86400000;
            for (let k = 0; k < count; k++) {
                const type = pick(TYPES);
                const [title, location, hours] = pick(TEMPLATES[type]);
                const date = addDays(start, Math.round((span * (k + random() * 0.8)) / count));
                const startHour = pick([8, 9, 10, 13, 14]);
                const endMinutes = startHour * 60 + hours * 60;
                const owner = pick(faculty);
                const capacity = random() < 0.5 ? pick([15, 20, 25, 30]) : null;
                const past = date < today;

                const { rows } = await client.query(
                    `INSERT INTO opportunity ("Faculty_ID", "Title", "Description", "Date", "Start_Time", "End_Time", "Duration",
                                              "Location", "Person_In_Charge", "Capacity", "Type", "Approval_Status", "Approver_ID")
                     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'Approved', $12) RETURNING "Opportunity_ID"`,
                    [owner.id, title, "Demo opportunity for the statistics dashboard.", date,
                     `${String(startHour).padStart(2, "0")}:00`,
                     `${String(Math.floor(endMinutes / 60)).padStart(2, "0")}:${endMinutes % 60 ? "30" : "00"}`,
                     hours, location, owner.name, capacity, type, approverId]
                );
                const oppId = rows[0].Opportunity_ID;
                opportunities++;

                // Who registers: likelier for more engaged students, up to capacity
                const limit = capacity || 30;
                const registered = students.filter((s) => random() < s.engagement * 0.75).slice(0, limit);
                // Most past events have attendance submitted; a couple don't yet
                const submitted = past && random() > 0.08;
                for (const s of registered) {
                    await client.query('INSERT INTO registration ("Student_ID", "Opportunity_ID") VALUES ($1, $2)', [s.id, oppId]);
                    registrations++;
                    if (!submitted) continue;
                    const attended = random() < 0.78 + s.engagement * 0.25;
                    // Full length usually; sometimes left early (half-hour steps)
                    const earned = attended ? Math.max(0.5, hours - (random() < 0.2 ? 0.5 * between(1, 2) : 0)) : 0;
                    await client.query(
                        'INSERT INTO attendance ("Student_ID", "Opportunity_ID", "Attended", "Hours_Earned") VALUES ($1, $2, $3, $4)',
                        [s.id, oppId, attended, earned]
                    );
                    attendanceRows++;
                    s.hours += earned;
                }
            }
        }

        // A cancelled one, two waiting for review and one expired (never reviewed)
        const extra = async (title, date, status, reason = null) => {
            const owner = pick(faculty);
            await client.query(
                `INSERT INTO opportunity ("Faculty_ID", "Title", "Date", "Start_Time", "End_Time", "Duration", "Location",
                                          "Person_In_Charge", "Type", "Approval_Status", "Cancellation_Reason", "Cancelled_By")
                 VALUES ($1, $2, $3, '10:00', '12:00', 2, 'Student Union', $4, 'events', $5, $6, $7)`,
                [owner.id, title, date, owner.name, status, reason, status === "Cancelled" ? owner.id : null]
            );
        };
        await extra("Fall Festival Setup", addDays(today, -20), "Cancelled", "Moved indoors and fully staffed.");
        await extra("Winter Coat Drive", addDays(today, 12), "Pending");
        await extra("Tutoring Kickoff Night", addDays(today, 40), "Pending");
        await extra("Thanksgiving Meal Packing", addDays(today, -3), "Pending");

        // Students' totals = sum of attended hours (as the app keeps them)
        for (const s of students) {
            await client.query('UPDATE student SET "Service_Hours_Total" = $1 WHERE "User_ID" = $2', [s.hours, s.id]);
        }

        await client.query("COMMIT");
        const totals = students.map((s) => s.hours).sort((a, b) => a - b);
        console.log(`Demo data added (replaced ${removed} earlier demo accounts):`);
        console.log(`  ${students.length} students (+2 waiting for approval), 4 faculty, ${opportunities} approved opportunities (+4 others)`);
        console.log(`  ${registrations} registrations, ${attendanceRows} attendance records`);
        console.log(`  student hours: min ${totals[0]}, median ${totals[Math.floor(totals.length / 2)]}, max ${totals[totals.length - 1]}`);
        console.log("Remove it with: npm run db:demo-stats -- --remove");
    } catch (error) {
        await client.query("ROLLBACK").catch(() => {});
        console.error("Demo data failed (nothing was saved):", error.message);
        process.exitCode = 1;
    } finally {
        client.release();
        await db.end();
    }
}

main();
