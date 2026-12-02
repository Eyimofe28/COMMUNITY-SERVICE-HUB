// =============================================================================
// API test suite - end-to-end tests of the REST API against the DEVELOPMENT database
// -----------------------------------------------------------------------------
// Run from the project root:   npm test
//
// What it does:
//   1. Starts the real backend (server.js) on a spare port.
//   2. Creates its own test accounts and opportunities (emails start with
//      "apitest."), calls the API exactly like the frontend does, and checks
//      status codes, messages and the data saved in the database.
//   3. Deletes everything it created and restores the admin settings it changed.
//
// SAFETY: refuses to run unless DB_ENVIRONMENT=development is set in
//   community-service-backend/.env, so it can never touch the live database.
// Some situations cannot be reached through the API without waiting (an event
// that already started, an attendance window that closed), so those rows are
// inserted directly into the database as test fixtures.
//
// Set TEST_TIMINGS_FILE=<path> to also save each request's response time as JSON.
// =============================================================================

const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env"), quiet: true });

const { test, before, after, describe } = require("node:test");
const assert = require("node:assert/strict");
const { spawn } = require("child_process");
const fs = require("fs");

if (process.env.DB_ENVIRONMENT !== "development") {
    console.error("Refusing to run: set DB_ENVIRONMENT=development in community-service-backend/.env (tests write to the database).");
    process.exit(1);
}

const db = require("../config/db");
const { hashPassword } = require("../utils/passwordPolicy");
const { todayOnCampus, addDays } = require("../utils/dates");

const PORT = 5055;
const BASE = `http://localhost:${PORT}/api`;
const RUN = Date.now().toString(36);               // keeps this run's emails unique
const email = (name) => `apitest.${RUN}.${name}@mvsu.edu`;
const PASSWORD = "Service!Hub26";

let server;
const timings = [];                                // { method, path, status, ms }

// ---------- helpers ----------

// Calls the API like the frontend does; returns { status, body, headers, ms }
async function api(method, url, { token, body, raw } = {}) {
    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    if (body !== undefined || raw !== undefined) headers["Content-Type"] = "application/json";

    const started = performance.now();
    const res = await fetch(BASE + url, { method, headers, body: raw ?? (body === undefined ? undefined : JSON.stringify(body)) });
    const ms = performance.now() - started;
    timings.push({ method, path: url.replace(/\/\d+/g, "/:id"), status: res.status, ms: Math.round(ms) });

    const text = await res.text();
    let parsed;
    try { parsed = JSON.parse(text); } catch { parsed = text; }
    return { status: res.status, body: parsed, headers: res.headers, ms };
}

// Last name from the account name: "faculty1" -> "Faculty"
const lastNameFor = (name) => {
    const letters = name.replace(/\d/g, "");
    return letters.charAt(0).toUpperCase() + letters.slice(1);
};

const signup = (name, role, extra = {}) => api("POST", "/auth/signup", {
    body: { firstName: "Test", lastName: lastNameFor(name), email: email(name), password: PASSWORD, role, ...extra },
});

async function login(name, password = PASSWORD) {
    const res = await api("POST", "/auth/login", { body: { email: email(name), password } });
    assert.equal(res.status, 200, `login ${name}: ${JSON.stringify(res.body)}`);
    return res.body;   // { token, role, userId, ... }
}

// A valid Create Opportunity body; override any field
const opportunity = (overrides = {}) => ({
    title: "Campus Cleanup",
    type: "environment",
    location: "Student Union",
    description: "Litter pick-up around the main quad.",
    date: addDays(todayOnCampus(), 7),
    startTime: "09:00",
    endTime: "11:30",
    ...overrides,
});

// Inserts an Approved opportunity straight into the database (for dates the API refuses)
async function insertApprovedOpportunity(facultyId, approverId, date, extra = {}) {
    const { rows } = await db.query(
        `INSERT INTO opportunity ("Faculty_ID", "Title", "Date", "Start_Time", "End_Time", "Duration",
                                  "Location", "Person_In_Charge", "Approval_Status", "Approver_ID", "Capacity")
         VALUES ($1, $2, $3, '09:00', '12:00', 3, 'Gym', 'Test Faculty', 'Approved', $4, $5)
         RETURNING "Opportunity_ID"`,
        [facultyId, extra.title || "Fixture Event", date, approverId, extra.capacity ?? null]
    );
    return rows[0].Opportunity_ID;
}

const registerDirect = (studentId, opportunityId) => db.query(
    'INSERT INTO registration ("Student_ID", "Opportunity_ID") VALUES ($1, $2)', [studentId, opportunityId]
);

const hoursTotal = async (studentId) => Number((await db.query(
    'SELECT "Service_Hours_Total" FROM student WHERE "User_ID" = $1', [studentId]
)).rows[0].Service_Hours_Total);

// ---------- shared state ----------
const u = {};            // logged-in users: u.student1 = { token, userId, ... }
let savedSettings;       // app_settings rows to restore afterwards

// ---------- setup / teardown ----------

before(async () => {
    // Start the backend on its own port
    server = spawn(process.execPath, [path.join(__dirname, "..", "server.js")], {
        // Rate limits stay on but x100, so the suite's many fast requests pass
        env: { ...process.env, PORT: String(PORT), RATE_LIMIT_MULTIPLIER: "100" },
        stdio: ["ignore", "ignore", "pipe"],
    });
    for (let i = 0; i < 60; i++) {
        try { if ((await fetch(`${BASE}/health`)).ok) break; } catch { /* not up yet */ }
        await new Promise((r) => setTimeout(r, 500));
    }

    // Remember the approval switches so they can be restored, then switch them off
    // Approval switches and the hours requirement are changed by tests; restore them afterwards
    savedSettings = (await db.query(
        `SELECT "Key", "Value" FROM app_settings WHERE "Key" LIKE 'require_approval_%' OR "Key" LIKE 'required_hours_%' OR "Key" IN ('max_capacity', 'semester_bounds', 'at_risk_hours_per_semester')`
    )).rows;
    await db.query(`UPDATE app_settings SET "Value" = 'false' WHERE "Key" LIKE 'require_approval_%'`);

    // A test admin (admins cannot sign up through the API)
    await db.query(
        `INSERT INTO users ("First_Name", "Last_Name", "Email", "Password_Hash", "Role") VALUES ('Test', 'Admin', $1, $2, 'admin')`,
        [email("admin"), await hashPassword(PASSWORD)]
    );

    // Accounts used across the suite
    for (const [name, role] of [["student1", "student"], ["student2", "student"], ["student3", "student"],
        ["faculty1", "faculty"], ["faculty2", "faculty"], ["approver1", "faculty"]]) {
        const res = await signup(name, role, role === "faculty" ? { department: "Computer Science" } : {});
        assert.equal(res.status, 201, `signup ${name}: ${JSON.stringify(res.body)}`);
    }
    for (const name of ["admin", "student1", "student2", "student3", "faculty1", "faculty2"]) {
        u[name] = await login(name);
    }
    const approverId = (await login("approver1")).userId;
    const promote = await api("PATCH", `/admin/faculty/${approverId}/approver`, { token: u.admin.token, body: { approver: true } });
    assert.equal(promote.status, 200);
    u.approver1 = await login("approver1");
});

after(async () => {
    try {
        // Everything this suite (or an earlier, interrupted run) created; cascades remove the rest
        await db.query(`DELETE FROM users WHERE "Email" LIKE 'apitest.%@mvsu.edu'`);
        for (const { Key, Value } of savedSettings || []) {
            await db.query('UPDATE app_settings SET "Value" = $1 WHERE "Key" = $2', [Value, Key]);
        }
        if (process.env.TEST_TIMINGS_FILE) {
            fs.writeFileSync(process.env.TEST_TIMINGS_FILE, JSON.stringify(timings, null, 2));
        }
    } finally {
        server?.kill();
        await db.end();
    }
});

// =============================================================================
// Registration and login
// =============================================================================
describe("Registration and login", () => {
    test("rejects a non-MVSU email", async () => {
        const res = await api("POST", "/auth/signup", { body: { firstName: "Test", lastName: "User", email: "someone@gmail.com", password: PASSWORD, role: "student" } });
        assert.equal(res.status, 400);
        assert.match(res.body.message, /mvsu\.edu/);
    });

    test("rejects a password that breaks the policy", async () => {
        const res = await api("POST", "/auth/signup", { body: { firstName: "Test", lastName: "User", email: email("weak"), password: "password", role: "student" } });
        assert.equal(res.status, 400);
        assert.match(res.body.message, /Password/);
    });

    test("refuses the admin role on public signup", async () => {
        const res = await api("POST", "/auth/signup", { body: { firstName: "Test", lastName: "User", email: email("sneaky"), password: PASSWORD, role: "admin" } });
        assert.equal(res.status, 400);
    });

    test("rejects a duplicate email with 409", async () => {
        const res = await signup("student1", "student");
        assert.equal(res.status, 409);
    });

    test("stores only a bcrypt hash of the password", async () => {
        const { rows } = await db.query('SELECT "Password_Hash" FROM users WHERE "Email" = $1', [email("student1")]);
        assert.match(rows[0].Password_Hash, /^\$2[aby]\$12\$/);
        assert.ok(!rows[0].Password_Hash.includes(PASSWORD));
    });

    test("wrong password and unknown email get the same 401 message", async () => {
        const wrong = await api("POST", "/auth/login", { body: { email: email("student1"), password: "Wrong!Pass1" } });
        const unknown = await api("POST", "/auth/login", { body: { email: email("nobody"), password: "Wrong!Pass1" } });
        assert.equal(wrong.status, 401);
        assert.equal(unknown.status, 401);
        assert.equal(wrong.body.message, unknown.body.message);
    });

    test("login returns a token and the student role", () => {
        assert.equal(u.student1.role, "student");
        assert.ok(u.student1.token.split(".").length === 3);
    });

    test("a promoted faculty member logs in with the approver role", () => {
        assert.equal(u.approver1.role, "approver");
    });

    test("protected routes reject a missing or tampered token", async () => {
        assert.equal((await api("GET", "/auth/me")).status, 401);
        const tampered = u.student1.token.slice(0, -2) + (u.student1.token.endsWith("A") ? "BB" : "AA");
        assert.equal((await api("GET", "/auth/me", { token: tampered })).status, 401);
    });

    test("SQL injection in the login email is treated as plain text", async () => {
        const res = await api("POST", "/auth/login", { body: { email: "' OR '1'='1' --@mvsu.edu", password: "x" } });
        assert.equal(res.status, 401);
        const { rows } = await db.query("SELECT COUNT(*)::int AS n FROM users");
        assert.ok(rows[0].n > 0);
    });

    test("change password needs the current password", async () => {
        const wrong = await api("POST", "/auth/change-password", { token: u.student3.token, body: { currentPassword: "Wrong!Pass1", newPassword: "Newer!Pass26" } });
        assert.equal(wrong.status, 400);
        const ok = await api("POST", "/auth/change-password", { token: u.student3.token, body: { currentPassword: PASSWORD, newPassword: "Newer!Pass26" } });
        assert.equal(ok.status, 200);
        assert.ok(ok.body.token, "a fresh token keeps this browser logged in");

        // Every older session is signed out; the fresh token works
        const old = await api("GET", "/auth/me", { token: u.student3.token });
        assert.equal(old.status, 401);
        assert.match(old.body.message, /password was changed/i);
        assert.equal((await api("GET", "/auth/me", { token: ok.body.token })).status, 200);

        // Later tests use the new login
        u.student3 = await login("student3", "Newer!Pass26");
        assert.equal((await api("GET", "/auth/me", { token: u.student3.token })).status, 200);
    });

    test("account details include member-since date and the office contact", async () => {
        const res = await api("GET", "/auth/me", { token: u.faculty1.token });
        assert.equal(res.status, 200);
        assert.ok(!Number.isNaN(new Date(res.body.memberSince).getTime()), "memberSince is a date");
        assert.equal(typeof res.body.officeContact, "string");
        assert.ok(res.body.officeContact.length > 0);
    });

    test("login is rate-limited after 10 attempts", async () => {
        const statuses = [];
        for (let i = 0; i < 11; i++) {
            statuses.push((await api("POST", "/auth/login", { body: { email: email("ratelimit"), password: "Wrong!Pass1" } })).status);
        }
        assert.deepEqual(statuses.slice(0, 10), Array(10).fill(401));
        assert.equal(statuses[10], 429);
    });
});

// =============================================================================
// Account approval
// =============================================================================
describe("Account approval", () => {
    test("with approval on, a new student is pending and cannot log in", async () => {
        assert.equal((await api("PUT", "/admin/settings/approval", { token: u.admin.token, body: { student: true } })).status, 200);
        const res = await signup("pending1", "student");
        assert.equal(res.status, 201);
        assert.equal(res.body.pendingApproval, true);

        const attempt = await api("POST", "/auth/login", { body: { email: email("pending1"), password: PASSWORD } });
        assert.equal(attempt.status, 403);
        assert.equal(attempt.body.code, "ACCOUNT_PENDING");
    });

    test("after an admin approves, the student can log in", async () => {
        const { rows } = await db.query('SELECT "User_ID" FROM users WHERE "Email" = $1', [email("pending1")]);
        assert.equal((await api("PATCH", `/admin/accounts/${rows[0].User_ID}/approve`, { token: u.admin.token })).status, 200);
        await login("pending1");
    });

    test("a declined account is refused at login with an explanation", async () => {
        await signup("pending2", "student");
        const { rows } = await db.query('SELECT "User_ID" FROM users WHERE "Email" = $1', [email("pending2")]);
        assert.equal((await api("PATCH", `/admin/accounts/${rows[0].User_ID}/decline`, { token: u.admin.token })).status, 200);
        const attempt = await api("POST", "/auth/login", { body: { email: email("pending2"), password: PASSWORD } });
        assert.equal(attempt.status, 403);
        assert.equal(attempt.body.code, "ACCOUNT_DECLINED");
        await api("PUT", "/admin/settings/approval", { token: u.admin.token, body: { student: false } });
    });
});

// =============================================================================
// Role-based access control
// =============================================================================
describe("Access control", () => {
    test("a student cannot create an opportunity", async () => {
        assert.equal((await api("POST", "/opportunity/create", { token: u.student1.token, body: opportunity() })).status, 403);
    });

    test("an approver cannot create an opportunity", async () => {
        const res = await api("POST", "/opportunity/create", { token: u.approver1.token, body: opportunity() });
        assert.equal(res.status, 403);
        assert.match(res.body.message, /approvers cannot create/i);
    });

    test("an admin cannot create an opportunity", async () => {
        const res = await api("POST", "/opportunity/create", { token: u.admin.token, body: opportunity() });
        assert.equal(res.status, 403);
        assert.match(res.body.message, /admins cannot/i);
    });

    test("non-admins cannot reach admin endpoints", async () => {
        assert.equal((await api("GET", "/admin/users", { token: u.faculty1.token })).status, 403);
        assert.equal((await api("GET", "/admin/users", { token: u.approver1.token })).status, 403);
    });

    test("faculty cannot register for opportunities", async () => {
        assert.equal((await api("POST", "/opportunity/register/1", { token: u.faculty1.token })).status, 403);
    });

    test("a role change applies on the next request, without logging in again", async () => {
        await api("PATCH", `/admin/faculty/${u.faculty2.userId}/approver`, { token: u.admin.token, body: { approver: true } });
        assert.equal((await api("GET", "/auth/me", { token: u.faculty2.token })).body.role, "approver");
        await api("PATCH", `/admin/faculty/${u.faculty2.userId}/approver`, { token: u.admin.token, body: { approver: false } });
        assert.equal((await api("GET", "/auth/me", { token: u.faculty2.token })).body.role, "faculty");
    });
});

// =============================================================================
// Opportunity creation, review and lifecycle
// =============================================================================
describe("Opportunity creation and review", () => {
    let pendingId;

    test("rejects dates outside tomorrow .. 365 days ahead", async () => {
        for (const date of [todayOnCampus(), addDays(todayOnCampus(), -3), addDays(todayOnCampus(), 400)]) {
            const res = await api("POST", "/opportunity/create", { token: u.faculty1.token, body: opportunity({ date }) });
            assert.equal(res.status, 400, `date ${date}`);
        }
    });

    test("rejects times off the half hour, outside 6 AM-10 PM, or longer than 12 hours", async () => {
        for (const [startTime, endTime] of [["09:15", "10:00"], ["05:00", "07:00"], ["06:00", "21:30"], ["10:00", "09:00"]]) {
            const res = await api("POST", "/opportunity/create", { token: u.faculty1.token, body: opportunity({ startTime, endTime }) });
            assert.equal(res.status, 400, `${startTime}-${endTime}`);
        }
    });

    test("rejects an out-of-range capacity", async () => {
        for (const capacity of [0, 151, 2.5]) {
            assert.equal((await api("POST", "/opportunity/create", { token: u.faculty1.token, body: opportunity({ capacity }) })).status, 400);
        }
    });

    test("creates a valid opportunity as Pending with a calculated duration", async () => {
        const res = await api("POST", "/opportunity/create", { token: u.faculty1.token, body: opportunity() });
        assert.equal(res.status, 201);
        pendingId = res.body.opportunityId;
        const { rows } = await db.query('SELECT * FROM opportunity WHERE "Opportunity_ID" = $1', [pendingId]);
        assert.equal(rows[0].Approval_Status, "Pending");
        assert.equal(Number(rows[0].Duration), 2.5);
        assert.equal(rows[0].Person_In_Charge, "Test Faculty");
        assert.equal(rows[0].Approver_ID, null);
        assert.equal(rows[0].Type, "environment");
    });

    test("a missing or unknown type is refused", async () => {
        for (const type of [undefined, "", "gardening", "OTHER"]) {
            const res = await api("POST", "/opportunity/create", { token: u.faculty1.token, body: opportunity({ type }) });
            assert.equal(res.status, 400, `type ${JSON.stringify(type)}`);
            assert.match(res.body.message, /type/i);
        }
    });

    test("the type is returned in the faculty member's list", async () => {
        const res = await api("GET", "/opportunity/my-submissions", { token: u.faculty1.token });
        assert.equal(res.body.submissions.find((o) => o.Opportunity_ID === pendingId).Type, "environment");
    });

    test("pending opportunities are hidden from students", async () => {
        const res = await api("GET", "/opportunity/approved", { token: u.student1.token });
        assert.ok(!res.body.opportunities.some((o) => o.Opportunity_ID === pendingId));
    });

    test("approvers see it in the pending queue", async () => {
        const res = await api("GET", "/opportunity/pending", { token: u.approver1.token });
        assert.ok(res.body.pending.some((o) => o.Opportunity_ID === pendingId));
    });

    test("rejecting without a reason is refused", async () => {
        const res = await api("PATCH", `/opportunity/approve/${pendingId}`, { token: u.approver1.token, body: { status: "Rejected" } });
        assert.equal(res.status, 400);
    });

    test("an approver cannot decide their own submission", async () => {
        const own = await insertApprovedOpportunity(u.approver1.userId, null, addDays(todayOnCampus(), 5));
        await db.query(`UPDATE opportunity SET "Approval_Status" = 'Pending' WHERE "Opportunity_ID" = $1`, [own]);
        const res = await api("PATCH", `/opportunity/approve/${own}`, { token: u.approver1.token, body: { status: "Approved" } });
        assert.equal(res.status, 403);
    });

    test("rejection with a reason, then edit and resubmit returns it to Pending", async () => {
        const rej = await api("PATCH", `/opportunity/approve/${pendingId}`, { token: u.approver1.token, body: { status: "Rejected", rejectionReason: "Please add a meeting point." } });
        assert.equal(rej.status, 200);
        const again = await api("PATCH", `/opportunity/approve/${pendingId}`, { token: u.approver1.token, body: { status: "Approved" } });
        assert.equal(again.status, 409, "decisions are final");

        const edit = await api("PUT", `/opportunity/${pendingId}`, { token: u.faculty1.token, body: opportunity({ location: "Student Union front steps", type: "campus" }) });
        assert.equal(edit.status, 200);
        const { rows } = await db.query('SELECT "Approval_Status", "Rejection_Reason", "Approver_ID", "Type" FROM opportunity WHERE "Opportunity_ID" = $1', [pendingId]);
        assert.deepEqual(rows[0], { Approval_Status: "Pending", Rejection_Reason: null, Approver_ID: null, Type: "campus" });
    });

    test("approval records the approver and makes it visible to students", async () => {
        const res = await api("PATCH", `/opportunity/approve/${pendingId}`, { token: u.approver1.token, body: { status: "Approved" } });
        assert.equal(res.status, 200);
        const { rows } = await db.query('SELECT "Approver_ID" FROM opportunity WHERE "Opportunity_ID" = $1', [pendingId]);
        assert.equal(rows[0].Approver_ID, u.approver1.userId);
        const browse = await api("GET", "/opportunity/approved", { token: u.student1.token });
        assert.ok(browse.body.opportunities.some((o) => o.Opportunity_ID === pendingId));
    });

    test("an admin rejection is recorded with the admin as decider", async () => {
        const created = await api("POST", "/opportunity/create", { token: u.faculty1.token, body: opportunity({ title: "Admin Review Test" }) });
        const id = created.body.opportunityId;
        const res = await api("PATCH", `/admin/opportunity/${id}/reject`, { token: u.admin.token, body: { reason: "Duplicate event." } });
        assert.equal(res.status, 200);
        const { rows } = await db.query('SELECT "Approver_ID", "Approval_Status" FROM opportunity WHERE "Opportunity_ID" = $1', [id]);
        assert.equal(rows[0].Approval_Status, "Rejected");
        assert.equal(rows[0].Approver_ID, u.admin.userId);
    });

    test("pending opportunities can be withdrawn; approved ones cannot", async () => {
        const created = await api("POST", "/opportunity/create", { token: u.faculty1.token, body: opportunity({ title: "Withdraw Me" }) });
        assert.equal((await api("DELETE", `/opportunity/${created.body.opportunityId}`, { token: u.faculty1.token })).status, 200);
        assert.equal((await api("DELETE", `/opportunity/${pendingId}`, { token: u.faculty1.token })).status, 400);
    });
});

// =============================================================================
// Student registration
// =============================================================================
describe("Student registration", () => {
    let openId;

    before(async () => {
        openId = await insertApprovedOpportunity(u.faculty1.userId, u.approver1.userId, addDays(todayOnCampus(), 10), { title: "Food Drive" });
    });

    test("a student registers once; a second attempt is refused", async () => {
        assert.equal((await api("POST", `/opportunity/register/${openId}`, { token: u.student1.token })).status, 201);
        assert.equal((await api("POST", `/opportunity/register/${openId}`, { token: u.student1.token })).status, 400);
    });

    test("a full opportunity refuses further registrations with 409", async () => {
        const small = await insertApprovedOpportunity(u.faculty1.userId, u.approver1.userId, addDays(todayOnCampus(), 10), { capacity: 1 });
        assert.equal((await api("POST", `/opportunity/register/${small}`, { token: u.student1.token })).status, 201);
        assert.equal((await api("POST", `/opportunity/register/${small}`, { token: u.student2.token })).status, 409);
    });

    test("simultaneous registrations never exceed capacity", async () => {
        const small = await insertApprovedOpportunity(u.faculty1.userId, u.approver1.userId, addDays(todayOnCampus(), 10), { capacity: 1 });
        const results = await Promise.all([u.student1, u.student2, u.student3].map((s) =>
            api("POST", `/opportunity/register/${small}`, { token: s.token })));
        assert.equal(results.filter((r) => r.status === 201).length, 1);
        const { rows } = await db.query('SELECT COUNT(*)::int AS n FROM registration WHERE "Opportunity_ID" = $1', [small]);
        assert.equal(rows[0].n, 1);
    });

    test("registration is closed once the event has started", async () => {
        const started = await insertApprovedOpportunity(u.faculty1.userId, u.approver1.userId, addDays(todayOnCampus(), -1));
        assert.equal((await api("POST", `/opportunity/register/${started}`, { token: u.student2.token })).status, 400);
    });

    test("a student can unregister before the event", async () => {
        assert.equal((await api("POST", `/opportunity/register/${openId}`, { token: u.student2.token })).status, 201);
        assert.equal((await api("DELETE", `/opportunity/unregister/${openId}`, { token: u.student2.token })).status, 200);
    });

    test("a cancelled opportunity shows its reason to registered students", async () => {
        const res = await api("PATCH", `/opportunity/${openId}/cancel`, { token: u.faculty1.token, body: { reason: "Venue closed for repairs." } });
        assert.equal(res.status, 200);
        const mine = await api("GET", "/opportunity/my-registrations", { token: u.student1.token });
        const row = mine.body.opportunities.find((o) => o.Opportunity_ID === openId);
        assert.equal(row.Approval_Status, "Cancelled");
        assert.equal(row.Cancellation_Reason, "Venue closed for repairs.");
        assert.equal(row.Cancelled_By_Office, false, "cancelled by the faculty member, not the office");
    });
});

// =============================================================================
// Expired pending opportunities (start time passed before review)
// =============================================================================
describe("Expired pending opportunities", () => {
    const insertPending = async (date, title) => (await db.query(
        `INSERT INTO opportunity ("Faculty_ID", "Title", "Date", "Start_Time", "End_Time", "Duration",
                                  "Location", "Person_In_Charge", "Approval_Status", "Type")
         VALUES ($1, $2, $3, '09:00', '11:00', 2, 'Gym', 'Test Faculty', 'Pending', 'other')
         RETURNING "Opportunity_ID"`,
        [u.faculty1.userId, title, date]
    )).rows[0].Opportunity_ID;
    const inQueue = async (id) =>
        (await api("GET", "/opportunity/pending", { token: u.approver1.token })).body.pending.some((o) => o.Opportunity_ID === id);

    test("an expired pending opportunity leaves the approvers' queue but stays Pending", async () => {
        const expired = await insertPending(addDays(todayOnCampus(), -2), "Expired Review");
        const upcoming = await insertPending(addDays(todayOnCampus(), 5), "Upcoming Review");
        assert.equal(await inQueue(expired), false, "expired one is not in the queue");
        assert.equal(await inQueue(upcoming), true, "future one still is");

        // Not rejected automatically - still Pending for the faculty member
        const mine = (await api("GET", "/opportunity/my-submissions", { token: u.faculty1.token })).body.submissions;
        assert.equal(mine.find((o) => o.Opportunity_ID === expired).Approval_Status, "Pending");
    });

    test("rescheduling an expired opportunity puts it back in the queue", async () => {
        const id = await insertPending(addDays(todayOnCampus(), -1), "Reschedule Me");
        const res = await api("PUT", `/opportunity/${id}`, {
            token: u.faculty1.token,
            body: opportunity({ title: "Reschedule Me", date: addDays(todayOnCampus(), 10) }),
        });
        assert.equal(res.status, 200, JSON.stringify(res.body));
        assert.equal(await inQueue(id), true);
    });

    test("an expired opportunity cannot be approved", async () => {
        const id = await insertPending(addDays(todayOnCampus(), -3), "Too Late");
        const res = await api("PATCH", `/opportunity/approve/${id}`, { token: u.approver1.token, body: { status: "Approved" } });
        assert.equal(res.status, 400);
    });
});

// =============================================================================
// Undoing an approval, and admin cancellation
// =============================================================================
describe("Approval undo and admin cancel", () => {
    const soon = () => addDays(todayOnCampus(), 8);
    const statusOf = async (id) => (await db.query(
        'SELECT "Approval_Status", "Approver_ID" FROM opportunity WHERE "Opportunity_ID" = $1', [id]
    )).rows[0];

    test("the approver can undo while nobody has registered; it returns to Pending", async () => {
        const id = await insertApprovedOpportunity(u.faculty1.userId, u.approver1.userId, soon());
        const res = await api("PATCH", `/opportunity/${id}/undo-approval`, { token: u.approver1.token });
        assert.equal(res.status, 200, JSON.stringify(res.body));
        assert.deepEqual(await statusOf(id), { Approval_Status: "Pending", Approver_ID: null });
        const queue = await api("GET", "/opportunity/pending", { token: u.approver1.token });
        assert.ok(queue.body.pending.some((o) => o.Opportunity_ID === id), "back in the pending queue");
    });

    test("only the person who approved it can undo it", async () => {
        const id = await insertApprovedOpportunity(u.faculty1.userId, u.approver1.userId, soon());
        assert.equal((await api("PATCH", `/opportunity/${id}/undo-approval`, { token: u.admin.token })).status, 403);
        assert.equal((await api("PATCH", `/opportunity/${id}/undo-approval`, { token: u.faculty1.token })).status, 403);
        assert.equal((await api("PATCH", `/opportunity/${id}/undo-approval`, { token: u.student1.token })).status, 403);
        assert.equal((await statusOf(id)).Approval_Status, "Approved");
    });

    test("undo is refused once a student has registered, or after the start", async () => {
        const withStudent = await insertApprovedOpportunity(u.faculty1.userId, u.approver1.userId, soon());
        await registerDirect(u.student2.userId, withStudent);
        const r1 = await api("PATCH", `/opportunity/${withStudent}/undo-approval`, { token: u.approver1.token });
        assert.equal(r1.status, 409);
        assert.match(r1.body.message, /administrator can cancel/i);

        const started = await insertApprovedOpportunity(u.faculty1.userId, u.approver1.userId, addDays(todayOnCampus(), -1));
        assert.equal((await api("PATCH", `/opportunity/${started}/undo-approval`, { token: u.approver1.token })).status, 400);
    });

    test("an admin cancels any approved opportunity with a reason; students see the office cancelled it", async () => {
        const id = await insertApprovedOpportunity(u.faculty2.userId, u.approver1.userId, soon(), { title: "Office Cancel Test" });
        await registerDirect(u.student1.userId, id);

        assert.equal((await api("PATCH", `/admin/opportunity/${id}/cancel`, { token: u.admin.token, body: { reason: "" } })).status, 400);
        assert.equal((await api("PATCH", `/admin/opportunity/${id}/cancel`, { token: u.approver1.token, body: { reason: "Not allowed" } })).status, 403);

        const res = await api("PATCH", `/admin/opportunity/${id}/cancel`, { token: u.admin.token, body: { reason: "Not a service activity." } });
        assert.equal(res.status, 200, JSON.stringify(res.body));

        const student = (await api("GET", "/opportunity/my-registrations", { token: u.student1.token })).body.opportunities.find((o) => o.Opportunity_ID === id);
        assert.equal(student.Approval_Status, "Cancelled");
        assert.equal(student.Cancellation_Reason, "Not a service activity.");
        assert.equal(student.Cancelled_By_Office, true);

        const faculty = (await api("GET", "/opportunity/my-submissions", { token: u.faculty2.token })).body.submissions.find((o) => o.Opportunity_ID === id);
        assert.equal(faculty.Cancelled_By_Office, true);

        assert.equal((await api("PATCH", `/admin/opportunity/${id}/cancel`, { token: u.admin.token, body: { reason: "Again" } })).status, 400, "already cancelled");
    });

    test("admins cannot cancel an opportunity that has started", async () => {
        const id = await insertApprovedOpportunity(u.faculty1.userId, u.approver1.userId, addDays(todayOnCampus(), -1));
        assert.equal((await api("PATCH", `/admin/opportunity/${id}/cancel`, { token: u.admin.token, body: { reason: "Too late" } })).status, 400);
    });
});

// =============================================================================
// Attendance and service hours
// =============================================================================
describe("Attendance and service hours", () => {
    let pastId;

    before(async () => {
        pastId = await insertApprovedOpportunity(u.faculty1.userId, u.approver1.userId, addDays(todayOnCampus(), -1), { title: "River Cleanup" });
        await registerDirect(u.student1.userId, pastId);
        await registerDirect(u.student2.userId, pastId);
    });

    test("only the owning faculty member can submit attendance", async () => {
        const res = await api("POST", `/opportunity/${pastId}/attendance`, { token: u.faculty2.token, body: { attendance: [{ studentId: u.student1.userId, attended: true, hoursEarned: 3 }] } });
        assert.equal(res.status, 403);
    });

    test("attendance cannot be submitted before the event starts", async () => {
        const future = await insertApprovedOpportunity(u.faculty1.userId, u.approver1.userId, addDays(todayOnCampus(), 3));
        await registerDirect(u.student1.userId, future);
        const res = await api("POST", `/opportunity/${future}/attendance`, { token: u.faculty1.token, body: { attendance: [{ studentId: u.student1.userId, attended: true, hoursEarned: 1 }] } });
        assert.equal(res.status, 400);
    });

    test("attendance cannot be changed more than 14 days after the event", async () => {
        const old = await insertApprovedOpportunity(u.faculty1.userId, u.approver1.userId, addDays(todayOnCampus(), -20));
        await registerDirect(u.student1.userId, old);
        const res = await api("POST", `/opportunity/${old}/attendance`, { token: u.faculty1.token, body: { attendance: [{ studentId: u.student1.userId, attended: true, hoursEarned: 1 }] } });
        assert.equal(res.status, 400);
    });

    test("invalid entries are refused and nothing is saved", async () => {
        for (const entry of [
            { studentId: u.student1.userId, attended: true, hoursEarned: 4 },     // more than the 3-hour event
            { studentId: u.student1.userId, attended: true, hoursEarned: 1.25 },  // not a half-hour step
            { studentId: u.student3.userId, attended: true, hoursEarned: 1 },     // not registered
        ]) {
            assert.equal((await api("POST", `/opportunity/${pastId}/attendance`, { token: u.faculty1.token, body: { attendance: [entry] } })).status, 400);
        }
        const { rows } = await db.query('SELECT COUNT(*)::int AS n FROM attendance WHERE "Opportunity_ID" = $1', [pastId]);
        assert.equal(rows[0].n, 0);
    });

    test("valid attendance credits hours; absent students get none", async () => {
        const res = await api("POST", `/opportunity/${pastId}/attendance`, { token: u.faculty1.token, body: { attendance: [
            { studentId: u.student1.userId, attended: true, hoursEarned: 3 },
            { studentId: u.student2.userId, attended: false, hoursEarned: 0 },
        ] } });
        assert.equal(res.status, 200);
        assert.equal(await hoursTotal(u.student1.userId), 3);
        assert.equal(await hoursTotal(u.student2.userId), 0);
    });

    test("correcting attendance recalculates totals instead of adding again", async () => {
        const body = { attendance: [{ studentId: u.student1.userId, attended: true, hoursEarned: 2.5 }] };
        assert.equal((await api("POST", `/opportunity/${pastId}/attendance`, { token: u.faculty1.token, body })).status, 200);
        assert.equal((await api("POST", `/opportunity/${pastId}/attendance`, { token: u.faculty1.token, body })).status, 200);
        assert.equal(await hoursTotal(u.student1.userId), 2.5);
        const { rows } = await db.query('SELECT COUNT(*)::int AS n FROM attendance WHERE "Opportunity_ID" = $1 AND "Student_ID" = $2', [pastId, u.student1.userId]);
        assert.equal(rows[0].n, 1);
    });

    test("a student cannot unregister once attendance is recorded", async () => {
        assert.equal((await api("DELETE", `/opportunity/unregister/${pastId}`, { token: u.student1.token })).status, 400);
    });

    test("attendance for 50 students is saved in under 2 seconds", async () => {
        const big = await insertApprovedOpportunity(u.faculty1.userId, u.approver1.userId, addDays(todayOnCampus(), -1), { title: "Large Event" });
        const hash = await hashPassword(PASSWORD);
        const ids = [];
        for (let i = 0; i < 50; i++) {
            const { rows } = await db.query(
                `INSERT INTO users ("First_Name", "Last_Name", "Email", "Password_Hash", "Role") VALUES ('Bulk', 'Student', $1, $2, 'student') RETURNING "User_ID"`,
                [email(`bulk${i}`), hash]
            );
            ids.push(rows[0].User_ID);
            await db.query('INSERT INTO student ("User_ID") VALUES ($1)', [rows[0].User_ID]);
            await registerDirect(rows[0].User_ID, big);
        }
        const res = await api("POST", `/opportunity/${big}/attendance`, { token: u.faculty1.token, body: {
            attendance: ids.map((studentId, i) => ({ studentId, attended: i % 5 !== 0, hoursEarned: i % 5 !== 0 ? 3 : 0 })),
        } });
        assert.equal(res.status, 200);
        assert.ok(res.ms < 2000, `took ${Math.round(res.ms)} ms`);
    });
});

// =============================================================================
// Announcements (communication)
// =============================================================================
describe("Announcements", () => {
    let eventId;

    before(async () => {
        eventId = await insertApprovedOpportunity(u.faculty1.userId, u.approver1.userId, addDays(todayOnCampus(), 6), { title: "Tutoring Night" });
        await registerDirect(u.student1.userId, eventId);
    });

    test("the owner posts an announcement on an approved opportunity", async () => {
        const res = await api("POST", `/communication/${eventId}`, { token: u.faculty1.token, body: { message: "Meet at the library entrance." } });
        assert.equal(res.status, 201);
    });

    test("empty messages, non-owners and students cannot post", async () => {
        assert.equal((await api("POST", `/communication/${eventId}`, { token: u.faculty1.token, body: { message: "   " } })).status, 400);
        const long = await api("POST", `/communication/${eventId}`, { token: u.faculty1.token, body: { message: "x".repeat(2001) } });
        assert.equal(long.status, 400, "announcements are capped at 2000 characters");
        assert.equal((await api("POST", `/communication/${eventId}`, { token: u.faculty2.token, body: { message: "Hi" } })).status, 403);
        assert.equal((await api("POST", `/communication/${eventId}`, { token: u.student1.token, body: { message: "Hi" } })).status, 403);
    });

    test("a registered student can read the announcements", async () => {
        const res = await api("GET", `/communication/${eventId}`, { token: u.student1.token });
        assert.equal(res.status, 200, JSON.stringify(res.body));
        assert.equal(res.body.messages[0].message, "Meet at the library entrance.");
    });

    test("an unregistered student cannot read them", async () => {
        assert.equal((await api("GET", `/communication/${eventId}`, { token: u.student2.token })).status, 403);
    });

    test("an approver cannot read another faculty member's announcements, even ones they approved", async () => {
        assert.equal((await api("GET", `/communication/${eventId}`, { token: u.approver1.token })).status, 403);
    });

    test("an approver posts and reads announcements for their own opportunity", async () => {
        const own = await insertApprovedOpportunity(u.approver1.userId, null, addDays(todayOnCampus(), 6), { title: "Approver's Own Event" });
        const post = await api("POST", `/communication/${own}`, { token: u.approver1.token, body: { message: "Bring gloves." } });
        assert.equal(post.status, 201);
        const read = await api("GET", `/communication/${own}`, { token: u.approver1.token });
        assert.equal(read.status, 200);
        assert.equal(read.body.messages[0].message, "Bring gloves.");
        assert.ok(read.body.messages[0].id, "each announcement has an id");
    });
});

// =============================================================================
// Service hours requirement (admin-set) and transfer students
// =============================================================================
describe("Hours requirement and transfer students", () => {
    let transfer; // logged-in student who said "transfer" at sign-up
    const me = async (token) => (await api("GET", "/auth/me", { token })).body;

    before(async () => {
        const res = await signup("transfer1", "student", { transferStudent: true });
        assert.equal(res.status, 201, JSON.stringify(res.body));
        transfer = await login("transfer1");
    });

    test("the transfer flag must be true or false", async () => {
        const res = await signup("transferbad", "student", { transferStudent: "yes" });
        assert.equal(res.status, 400);
    });

    test("a declared transfer student is pending and keeps the standard requirement", async () => {
        const body = await me(transfer.token);
        assert.equal(body.transferStatus, "pending");
        assert.equal(body.requiredHours, body.requirements.standard);
        assert.equal((await me(u.student1.token)).transferStatus, "none");
    });

    test("once an admin confirms, the transfer requirement applies", async () => {
        const res = await api("PATCH", `/admin/students/${transfer.userId}/transfer`, { token: u.admin.token, body: { status: "confirmed" } });
        assert.equal(res.status, 200, JSON.stringify(res.body));
        const body = await me(transfer.token);
        assert.equal(body.transferStatus, "confirmed");
        assert.equal(body.requiredHours, body.requirements.transfer);
    });

    test("only admins set transfer status or the requirement, with valid values", async () => {
        assert.equal((await api("PATCH", `/admin/students/${transfer.userId}/transfer`, { token: u.faculty1.token, body: { status: "none" } })).status, 403);
        assert.equal((await api("PATCH", `/admin/students/${transfer.userId}/transfer`, { token: u.admin.token, body: { status: "pending" } })).status, 400);
        assert.equal((await api("PUT", "/admin/settings/required-hours", { token: u.student1.token, body: { standard: 50 } })).status, 403);
        for (const bad of [0, 2.3, 600, "60", null]) {
            const res = await api("PUT", "/admin/settings/required-hours", { token: u.admin.token, body: { standard: bad } });
            assert.equal(res.status, 400, `value ${JSON.stringify(bad)}`);
        }
    });

    test("a new requirement applies to every student of that type immediately", async () => {
        const res = await api("PUT", "/admin/settings/required-hours", { token: u.admin.token, body: { standard: 55.5, transfer: 35 } });
        assert.equal(res.status, 200, JSON.stringify(res.body));
        assert.equal(res.body.standard, 55.5);
        assert.equal(res.body.transfer, 35);
        assert.ok(res.body.students.transfer >= 1, "counts the confirmed transfer student");

        assert.equal((await me(u.student1.token)).requiredHours, 55.5);
        assert.equal((await me(transfer.token)).requiredHours, 35);

        const settings = await api("GET", "/admin/settings/required-hours", { token: u.admin.token });
        assert.deepEqual([settings.body.standard, settings.body.transfer], [55.5, 35]);
    });

    test("setting a student back to standard uses the standard requirement again", async () => {
        await api("PATCH", `/admin/students/${transfer.userId}/transfer`, { token: u.admin.token, body: { status: "none" } });
        const body = await me(transfer.token);
        assert.equal(body.transferStatus, "none");
        assert.equal(body.requiredHours, body.requirements.standard);
    });

    test("the admin user list shows transfer status", async () => {
        const users = (await api("GET", "/admin/users", { token: u.admin.token })).body.users;
        assert.equal(users.find((x) => x.User_ID === transfer.userId).Transfer_Status, "none");
    });
});
// =============================================================================
// Statistics dashboard (admins) - checked on an isolated past semester (Fall 2001)
// =============================================================================
describe("Statistics dashboard", () => {
    const sid = {}; // s1..s6 -> User_ID (students made only for these tests)
    let oppA, oppB;

    const insertStudent = async (name) => {
        const { rows } = await db.query(
            `INSERT INTO users ("First_Name", "Last_Name", "Email", "Password_Hash", "Role", "Account_Status")
             VALUES ('Stat', $1, $2, 'x', 'student', 'approved') RETURNING "User_ID"`,
            [name, email(`stat-${name}`)]
        );
        await db.query('INSERT INTO student ("User_ID") VALUES ($1)', [rows[0].User_ID]);
        return rows[0].User_ID;
    };
    const insertOpp = async (date, status, title) => (await db.query(
        `INSERT INTO opportunity ("Faculty_ID", "Title", "Date", "Start_Time", "End_Time", "Duration",
                                  "Location", "Person_In_Charge", "Approval_Status", "Type")
         VALUES ($1, $2, $3, '09:00', '12:00', 3, 'Gym', 'Test Faculty', $4, 'outreach')
         RETURNING "Opportunity_ID"`,
        [u.faculty1.userId, title, date, status]
    )).rows[0].Opportunity_ID;
    const register = (student, opp) => registerDirect(sid[student], opp);
    const attend = (student, opp, attended, hours) => db.query(
        'INSERT INTO attendance ("Student_ID", "Opportunity_ID", "Attended", "Hours_Earned") VALUES ($1, $2, $3, $4)',
        [sid[student], opp, attended, hours]
    );
    const stats = (period, token = u.admin.token) => api("GET", `/admin/statistics?period=${period}`, { token });

    before(async () => {
        for (const s of ["s1", "s2", "s3", "s4", "s5", "s6"]) sid[s] = await insertStudent(s);

        // A: 6 registered, 5 attended (2 + 2 + 3 + 1.5 + 2 = 10.5 h), 1 absent
        oppA = await insertOpp("2001-09-10", "Approved", "Stats A");
        for (const s of ["s1", "s2", "s3", "s4", "s5", "s6"]) await register(s, oppA);
        await attend("s1", oppA, true, 2);
        await attend("s2", oppA, true, 2);
        await attend("s3", oppA, true, 3);
        await attend("s4", oppA, true, 1.5);
        await attend("s5", oppA, true, 2);
        await attend("s6", oppA, false, 0);

        // B: 3 registered, 2 attended (1 h each), 1 not recorded yet
        oppB = await insertOpp("2001-10-05", "Approved", "Stats B");
        for (const s of ["s1", "s2", "s3"]) await register(s, oppB);
        await attend("s1", oppB, true, 1);
        await attend("s2", oppB, true, 1);

        // C: cancelled - its registration must not count
        const oppC = await insertOpp("2001-11-01", "Cancelled", "Stats C");
        await register("s4", oppC);

        // Spring 2002: a group of only 2 students
        const oppD = await insertOpp("2002-02-01", "Approved", "Stats D");
        for (const s of ["s1", "s2"]) {
            await register(s, oppD);
            await attend(s, oppD, true, 3);
        }
    });

    test("totals, pooled attendance rate and cancelled count for a semester", async () => {
        const res = await stats("fall-2001");
        assert.equal(res.status, 200, JSON.stringify(res.body));
        assert.equal(res.body.period.label, "Fall 2001");
        const { attendanceRateCI, ...totals } = res.body.totals;
        assert.deepEqual(totals, {
            opportunities: 2,
            opportunitiesWithAttendance: 2,
            cancelled: 1,
            registrations: 9,        // 6 + 3 (cancelled C left out)
            recordedAttendance: 8,   // 6 + 2 (B's third student not recorded yet)
            attendees: 7,            // 5 + 2
            verifiedHours: 12.5,     // 10.5 + 2
            attendanceRate: 87.5,    // pooled: 7 / 8
        });
        // 6 students recorded (>= 5): bootstrap interval around the pooled rate
        assert.ok(attendanceRateCI.low <= 87.5 && 87.5 <= attendanceRateCI.high, JSON.stringify(attendanceRateCI));
        assert.ok(attendanceRateCI.low >= 0 && attendanceRateCI.high <= 100);
    });

    test("per-opportunity rows with their own rates", async () => {
        const rows = (await stats("fall-2001")).body.opportunities;
        const a = rows.find((r) => r.id === oppA);
        const b = rows.find((r) => r.id === oppB);
        assert.deepEqual(
            [a.registrations, a.recordedAttendance, a.attendees, a.hours, a.attendanceRate],
            [6, 6, 5, 10.5, 83.3]
        );
        // Wilson for 5 of 6 and 2 of 2 (rounded to 1 decimal)
        const { wilson } = require("../utils/confidence");
        const asPct = (ci) => ({ low: Math.round(ci.low * 1000) / 10, high: Math.round(ci.high * 1000) / 10 });
        assert.deepEqual(a.attendanceRateCI, asPct(wilson(5, 6)));
        assert.deepEqual(b.attendanceRateCI, { low: asPct(wilson(2, 2)).low, high: 100 });
        assert.deepEqual(
            [b.registrations, b.recordedAttendance, b.attendees, b.hours, b.attendanceRate],
            [3, 2, 2, 2, 100]
        );
        assert.equal(rows.length, 2, "cancelled opportunity not listed");
    });

    test("engagement: 5 active students shown exactly, with mean and median", async () => {
        const e = (await stats("fall-2001")).body.engagement;
        // hours per active student: s1 3, s2 3, s3 3, s4 1.5, s5 2 (s6 was absent)
        assert.equal(e.activeStudents, 5);
        assert.equal(e.meanHoursPerActiveStudent, 2.5); // 12.5 / 5
        assert.equal(e.medianHoursPerActiveStudent, 3); // 1.5, 2, [3], 3, 3
    });

    test("engagement: a group under 5 is shown as <5 and its average is withheld", async () => {
        const res = await stats("spring-2002");
        assert.equal(res.body.totals.attendees, 2);
        assert.equal(res.body.engagement.activeStudents, "<5");
        assert.equal(res.body.engagement.meanHoursPerActiveStudent, null);
        assert.equal(res.body.engagement.medianHoursPerActiveStudent, null);
        // No intervals for groups under 5 (they would reveal the group's size)
        assert.equal(res.body.engagement.medianHoursCI, null);
        assert.equal(res.body.totals.attendanceRateCI, null);
        for (const v of Object.values(res.body.engagement.progress)) {
            assert.ok(v === "<5" || (Number.isInteger(v) && (v === 0 || v >= 5)), `progress value ${v}`);
        }
    });

    test("comparison with the previous semester and the list of semesters", async () => {
        const res = await stats("spring-2002");
        assert.equal(res.body.previous.key, "fall-2001");
        assert.equal(res.body.previous.totals.attendees, 7);
        // Change in rate: 2/2 vs 7/8 -> +12.5 pts, Newcombe interval includes 0
        const { newcombe } = require("../utils/confidence");
        const expected = newcombe(2, 2, 7, 8);
        assert.equal(res.body.previous.rateChange.points, 12.5);
        assert.equal(res.body.previous.rateChange.low, Math.round(expected.low * 1000) / 10);
        assert.equal(res.body.previous.rateChange.significant, false);
        const keys = res.body.periods.map((p) => p.key);
        assert.ok(keys.includes("fall-2001") && keys.includes("spring-2002"));
        assert.equal(keys[keys.length - 1], "all");
        assert.ok(keys.indexOf("spring-2002") < keys.indexOf("fall-2001"), "newest first");
    });

    test("a semester with no opportunities has zero totals and no rate", async () => {
        const t = (await stats("summer-2001")).body.totals;
        assert.equal(t.registrations, 0);
        assert.equal(t.attendanceRate, null);
    });

    test("admins only, and the period must be valid", async () => {
        assert.equal((await stats("fall-2001", u.student1.token)).status, 403);
        assert.equal((await stats("fall-2001", u.faculty1.token)).status, 403);
        assert.equal((await stats("winter-2001")).status, 400);
        assert.equal((await api("GET", "/admin/statistics", { token: u.admin.token })).status, 200, "defaults to the current semester");
    });

    test("admins choose the semester months and the dashboard regroups", async () => {
        const put = (body, token = u.admin.token) => api("PUT", "/admin/settings/semesters", { token, body });
        assert.equal((await put({ springEndMonth: 9, summerEndMonth: 10 }, u.faculty1.token)).status, 403);
        for (const bad of [{ springEndMonth: 7, summerEndMonth: 7 }, { springEndMonth: 5, summerEndMonth: 12 }, { springEndMonth: "5", summerEndMonth: 7 }]) {
            assert.equal((await put(bad)).status, 400, JSON.stringify(bad));
        }

        // Spring Jan-Sep, Summer Oct, Fall Nov-Dec: A (Sep 10) is now Spring, B (Oct 5) Summer
        const res = await put({ springEndMonth: 9, summerEndMonth: 10 });
        assert.equal(res.status, 200, JSON.stringify(res.body));
        assert.deepEqual(res.body.terms.map((t) => `${t.from}-${t.to}`), ["January-September", "October-October", "November-December"]);
        assert.equal((await stats("spring-2001")).body.totals.registrations, 6);
        assert.equal((await stats("summer-2001")).body.totals.registrations, 3);
        assert.equal((await stats("fall-2001")).body.totals.registrations, 0);

        await put({ springEndMonth: 5, summerEndMonth: 7 });
        assert.equal((await stats("fall-2001")).body.totals.registrations, 9, "back to the default split");
        const back = await api("GET", "/admin/settings/semesters", { token: u.admin.token });
        assert.deepEqual([back.body.springEndMonth, back.body.summerEndMonth], [5, 7]);
    });
});
// =============================================================================
// Most students per opportunity (admin-set, default 150)
// =============================================================================
describe("Student limit per opportunity", () => {
    const capOf = async (id) => (await db.query('SELECT "Capacity" FROM opportunity WHERE "Opportunity_ID" = $1', [id])).rows[0].Capacity;
    const setMax = (maxCapacity, token = u.admin.token) => api("PUT", "/admin/settings/max-capacity", { token, body: { maxCapacity } });

    test("defaults to 150; 150 is allowed, 151 is not", async () => {
        assert.equal((await api("GET", "/opportunity/limits", { token: u.faculty1.token })).body.maxCapacity, 150);
        const ok = await api("POST", "/opportunity/create", { token: u.faculty1.token, body: opportunity({ capacity: 150 }) });
        assert.equal(ok.status, 201, JSON.stringify(ok.body));
        const over = await api("POST", "/opportunity/create", { token: u.faculty1.token, body: opportunity({ capacity: 151 }) });
        assert.equal(over.status, 400);
        assert.match(over.body.message, /1 to 150/);
    });

    test("leaving it empty stores the maximum (no unlimited events)", async () => {
        const res = await api("POST", "/opportunity/create", { token: u.faculty1.token, body: opportunity({ capacity: "" }) });
        assert.equal(res.status, 201);
        assert.equal(await capOf(res.body.opportunityId), 150);
    });

    test("lowering the maximum: new events use it, existing events keep theirs", async () => {
        const before = await api("POST", "/opportunity/create", { token: u.faculty1.token, body: opportunity({ capacity: 140 }) });
        const res = await setMax(100);
        assert.equal(res.status, 200, JSON.stringify(res.body));
        assert.ok(res.body.eventsAbove >= 1, "reports events that keep a higher limit");

        assert.equal(await capOf(before.body.opportunityId), 140, "existing event keeps its capacity");
        assert.equal((await api("POST", "/opportunity/create", { token: u.faculty1.token, body: opportunity({ capacity: 120 }) })).status, 400);
        const empty = await api("POST", "/opportunity/create", { token: u.faculty1.token, body: opportunity() });
        assert.equal(await capOf(empty.body.opportunityId), 100);
        await setMax(150);
    });

    test("only admins change it, to a whole number from 1 to 500", async () => {
        assert.equal((await setMax(120, u.faculty1.token)).status, 403);
        assert.equal((await api("GET", "/opportunity/limits", { token: u.student1.token })).status, 403);
        for (const bad of [0, 501, 2.5, "150", null]) {
            assert.equal((await setMax(bad)).status, 400, `value ${JSON.stringify(bad)}`);
        }
        assert.deepEqual((await api("GET", "/admin/settings/max-capacity", { token: u.admin.token })).body, { maxCapacity: 150, ceiling: 500 });
    });
});
// =============================================================================
// Student Hours and the read-only data browser (admins only)
// =============================================================================
describe("Student hours and data browser", () => {
    test("admins see each student's hours against their own requirement", async () => {
        const res = await api("GET", "/admin/students/hours", { token: u.admin.token });
        assert.equal(res.status, 200, JSON.stringify(res.body));
        const s1 = res.body.students.find((s) => s.userId === u.student1.userId);
        assert.equal(s1.hours, await hoursTotal(u.student1.userId), "same total the student sees");
        assert.equal(s1.requiredHours, res.body.requirements.standard);
        assert.equal(s1.status, s1.hours >= s1.requiredHours ? "met" : s1.hours > 0 ? "in_progress" : "none");
        assert.ok(!JSON.stringify(res.body).includes("Password_Hash"));
    });

    test("a student's record adds up to their total", async () => {
        const res = await api("GET", `/admin/students/${u.student1.userId}/hours`, { token: u.admin.token });
        assert.equal(res.status, 200, JSON.stringify(res.body));
        assert.equal(res.body.recordedTotal, res.body.student.hours);
        for (const r of res.body.records) {
            assert.ok(["attended", "missed", "cancelled", "awaiting", "upcoming"].includes(r.outcome), r.outcome);
        }
        assert.equal((await api("GET", "/admin/students/999999/hours", { token: u.admin.token })).status, 404);
    });

    test("only admins see student hours and the data browser", async () => {
        for (const token of [u.student1.token, u.faculty1.token, u.approver1.token]) {
            assert.equal((await api("GET", "/admin/students/hours", { token })).status, 403);
            assert.equal((await api("GET", `/admin/students/${u.student1.userId}/hours`, { token })).status, 403);
            assert.equal((await api("GET", "/admin/data", { token })).status, 403);
            assert.equal((await api("GET", "/admin/data/users", { token })).status, 403);
        }
    });

    test("the data browser never shows password hashes", async () => {
        const res = await api("GET", `/admin/data/users?search=${encodeURIComponent(email("student1"))}`, { token: u.admin.token });
        assert.equal(res.status, 200);
        assert.equal(res.body.total, 1);
        assert.ok(!res.body.columns.some((c) => /password_hash/i.test(c.key)));
        assert.ok(!JSON.stringify(res.body.rows).includes("$2"), "no bcrypt hash in any value");
    });

    test("only listed tables; sort and search cannot be used to inject SQL", async () => {
        assert.equal((await api("GET", "/admin/data/pg_user", { token: u.admin.token })).status, 404);
        const res = await api("GET", `/admin/data/users?sort=${encodeURIComponent('"User_ID"; DROP TABLE users;--')}&search=${encodeURIComponent("' OR 1=1 --")}`, { token: u.admin.token });
        assert.equal(res.status, 200);
        assert.equal(res.body.sort, "User_ID", "unknown sort falls back to the default column");
        assert.equal(res.body.total, 0, "search text is matched literally");
        const { rows } = await db.query("SELECT COUNT(*)::int AS n FROM users");
        assert.ok(rows[0].n > 0, "users table still there");
    });

    test("pages of 50, and export returns every matching row", async () => {
        const list = await api("GET", "/admin/data", { token: u.admin.token });
        const reg = list.body.tables.find((t) => t.key === "registration");
        const page = await api("GET", "/admin/data/registration?page=1", { token: u.admin.token });
        assert.equal(page.body.pageSize, 50);
        assert.ok(page.body.rows.length <= 50);
        assert.equal(page.body.total, reg.rows);
        const all = await api("GET", "/admin/data/registration?export=1", { token: u.admin.token });
        assert.equal(all.body.rows.length, Math.min(reg.rows, 5000));
    });
});
// =============================================================================
// Verified hours credited by the office (V1)
// =============================================================================
describe("Verified hours credits", () => {
    const today = todayOnCampus();
    const add = (body, token = u.admin.token, student = u.student2.userId) =>
        api("POST", `/admin/students/${student}/hour-credits`, { token, body });
    const valid = { hours: 12.5, earnedOn: addDays(today, -30), note: "Paper log, verified by the office" };
    let creditId;
    let before;

    test("bad input and non-admins are refused", async () => {
        for (const body of [
            { ...valid, hours: 0 },
            { ...valid, hours: 0.3 },
            { ...valid, hours: 101 },
            { ...valid, hours: "lots" },
            { ...valid, earnedOn: addDays(today, 1) },
            { ...valid, earnedOn: "2026-02-30" },
            { ...valid, earnedOn: addDays(today, -365 * 11) },
            { ...valid, note: "ok" },
            { ...valid, note: "x".repeat(501) },
        ]) {
            const res = await add(body);
            assert.equal(res.status, 400, `${JSON.stringify(body)} -> ${JSON.stringify(res.body)}`);
        }
        assert.equal((await add(valid, u.admin.token, 999999)).status, 404);
        for (const token of [u.student2.token, u.faculty1.token, u.approver1.token]) {
            assert.equal((await add(valid, token)).status, 403);
        }
    });

    test("an admin credit adds to the student's total and shows in their record", async () => {
        before = await hoursTotal(u.student2.userId);
        const res = await add(valid);
        assert.equal(res.status, 201, JSON.stringify(res.body));
        creditId = res.body.creditId;
        assert.equal(await hoursTotal(u.student2.userId), before + 12.5);

        const record = await api("GET", `/admin/students/${u.student2.userId}/hours`, { token: u.admin.token });
        const credit = record.body.credits.find((c) => c.id === creditId);
        assert.equal(credit.hours, 12.5);
        assert.equal(credit.earnedOn, valid.earnedOn);
        assert.equal(credit.addedBy, "Test Admin");
        assert.equal(credit.removed, false);
        assert.equal(record.body.recordedTotal, record.body.student.hours, "record still adds up");

        const list = await api("GET", "/admin/students/hours", { token: u.admin.token });
        assert.equal(list.body.students.find((s) => s.userId === u.student2.userId).creditedHours, 12.5);
    });

    test("the student sees the credit and its note, but not who added it", async () => {
        const me = await api("GET", "/auth/me", { token: u.student2.token });
        const credit = me.body.credits.find((c) => c.id === creditId);
        assert.equal(credit.note, valid.note);
        assert.equal(credit.addedBy, undefined);
    });

    test("recalculating the total (as saving attendance does) keeps the credit", async () => {
        const { recalculateServiceHours } = require("../utils/serviceHours");
        await recalculateServiceHours(db, [u.student2.userId]);
        assert.equal(await hoursTotal(u.student2.userId), before + 12.5);
    });

    test("removing needs a reason, keeps the history and takes the hours off", async () => {
        const remove = (body) => api("PATCH", `/admin/hour-credits/${creditId}/remove`, { token: u.admin.token, body });
        assert.equal((await remove({ reason: "" })).status, 400);
        const res = await remove({ reason: "Entered for the wrong student" });
        assert.equal(res.status, 200, JSON.stringify(res.body));
        assert.equal(await hoursTotal(u.student2.userId), before);
        assert.equal((await remove({ reason: "Entered for the wrong student" })).status, 409);
        assert.equal((await api("PATCH", "/admin/hour-credits/999999/remove", { token: u.admin.token, body: { reason: "Not there" } })).status, 404);

        const record = await api("GET", `/admin/students/${u.student2.userId}/hours`, { token: u.admin.token });
        const credit = record.body.credits.find((c) => c.id === creditId);
        assert.equal(credit.removed, true);
        assert.equal(credit.removalReason, "Entered for the wrong student");
        assert.equal(credit.removedBy, "Test Admin");
        const me = await api("GET", "/auth/me", { token: u.student2.token });
        assert.ok(!me.body.credits.some((c) => c.id === creditId), "removed credits are not shown to the student");
    });

    test("the data browser lists credits", async () => {
        const res = await api("GET", "/admin/data/hour_credit?search=wrong%20student", { token: u.admin.token });
        assert.equal(res.status, 200, JSON.stringify(res.body));
        assert.ok(res.body.rows.length >= 1);
    });
});
// =============================================================================
// Expected graduation term (G1)
// =============================================================================
describe("Graduation term", () => {
    const g = {};              // g.student = login body; g.earliest = { season, year }
    const historyCount = async (id) =>
        (await db.query('SELECT COUNT(*)::int AS n FROM grad_term_history WHERE "Student_ID" = $1', [id])).rows[0].n;
    const listRow = async (id) =>
        (await api("GET", "/admin/students/hours", { token: u.admin.token })).body.students.find((s) => s.userId === id);

    before(async () => {
        // The earliest term a student may pick right now (from any student's /me)
        g.earliest = (await api("GET", "/auth/me", { token: u.student1.token })).body.graduation.earliest;
        const res = await signup("grad1", "student", { gradSeason: g.earliest.season, gradYear: g.earliest.year });
        assert.equal(res.status, 201, JSON.stringify(res.body));
        g.student = await login("grad1");
    });

    test("anyone can list the terms a student may pick (sign-up form)", async () => {
        const res = await api("GET", "/auth/grad-terms");
        assert.equal(res.status, 200);
        assert.equal(res.body.options[0].season, g.earliest.season);
        assert.equal(res.body.options[0].year, g.earliest.year);
        assert.equal(res.body.options.at(-1).label, `Fall ${g.earliest.year + 6}`);
    });

    test("sign-up saves the term and starts its history", async () => {
        const me = (await api("GET", "/auth/me", { token: g.student.token })).body;
        assert.equal(me.graduation.term.label, `${g.earliest.season} ${g.earliest.year}`);
        assert.equal(me.graduation.semestersLeft, 1, "graduating this semester: 1 left");
        assert.equal(me.graduation.passed, false);
        assert.equal(typeof me.graduation.atRiskLimit, "number");
        assert.equal(await historyCount(g.student.userId), 1);
    });

    test("sign-up rejects a past or malformed term", async () => {
        const past = await signup("grad2", "student", { gradSeason: "Spring", gradYear: 2001 });
        assert.equal(past.status, 400);
        assert.match(past.body.message, /or later/);
        const bad = await signup("grad3", "student", { gradSeason: "Summer", gradYear: 2030 });
        assert.equal(bad.status, 400);
        // Optional: a student can sign up without one
        assert.equal((await signup("grad4", "student")).status, 201);
        const me = (await api("GET", "/auth/me", { token: (await login("grad4")).token })).body;
        assert.equal(me.graduation.term, null);
    });

    test("graduating this semester with no hours is at risk", async () => {
        const row = await listRow(g.student.userId);
        assert.equal(row.semestersLeft, 1);
        assert.equal(row.perSemester, row.requiredHours);
        assert.equal(row.atRisk, true);
        assert.equal(row.movedIn, null, "the first term set is not a move");
    });

    test("a student moving their term is logged and shown as moved in", async () => {
        const later = { season: "Fall", year: g.earliest.year + 2 };
        const res = await api("PUT", "/auth/grad-term", { token: g.student.token, body: later });
        assert.equal(res.status, 200, JSON.stringify(res.body));
        assert.equal(res.body.gradTerm.label, `Fall ${later.year}`);
        assert.equal(await historyCount(g.student.userId), 2);

        const list = (await api("GET", "/admin/students/hours", { token: u.admin.token })).body;
        const row = list.students.find((s) => s.userId === g.student.userId);
        assert.equal(row.gradTerm.key, `fall-${later.year}`);
        assert.equal(row.movedIn.from.label, `${g.earliest.season} ${g.earliest.year}`);
        assert.equal(row.movedIn.byStudent, true);
        assert.equal(row.atRisk, false, "more semesters left: no longer at risk");
        assert.ok(list.recentMoves.some((m) => m.userId === g.student.userId && m.to.key === `fall-${later.year}`));
        assert.equal(list.recentMoveDays, 60);
    });

    test("saving the same term changes nothing; students cannot pick a past term", async () => {
        const me = (await api("GET", "/auth/me", { token: g.student.token })).body;
        const same = await api("PUT", "/auth/grad-term", { token: g.student.token, body: { season: me.graduation.term.season, year: me.graduation.term.year } });
        assert.equal(same.status, 200);
        assert.match(same.body.message, /Nothing changed/);
        assert.equal(await historyCount(g.student.userId), 2);
        assert.equal((await api("PUT", "/auth/grad-term", { token: g.student.token, body: { season: "Fall", year: 2001 } })).status, 400);
    });

    test("an admin can correct it, including to a past term", async () => {
        const res = await api("PUT", `/admin/students/${g.student.userId}/grad-term`, { token: u.admin.token, body: { season: "Spring", year: 2020 } });
        assert.equal(res.status, 200, JSON.stringify(res.body));
        const row = await listRow(g.student.userId);
        assert.equal(row.termPassed, true, "past term, requirement not met");
        assert.equal(row.atRisk, false);

        const detail = (await api("GET", `/admin/students/${g.student.userId}/hours`, { token: u.admin.token })).body;
        assert.equal(detail.gradTermHistory.length, 3);
        assert.equal(detail.gradTermHistory[0].to.label, "Spring 2020");
        assert.equal(detail.gradTermHistory[0].changedByRole, "admin");
        assert.equal(detail.student.gradTerm.label, "Spring 2020");

        assert.equal((await api("PUT", "/admin/students/999999/grad-term", { token: u.admin.token, body: { season: "Fall", year: 2027 } })).status, 404);
    });

    test("a student can clear it", async () => {
        const res = await api("PUT", "/auth/grad-term", { token: g.student.token, body: { season: null, year: null } });
        assert.equal(res.status, 200);
        assert.equal(res.body.gradTerm, null);
        assert.equal((await listRow(g.student.userId)).gradTerm, null);
    });

    test("only students set their own term; only admins correct others", async () => {
        const body = { season: "Fall", year: g.earliest.year + 1 };
        for (const token of [u.faculty1.token, u.approver1.token, u.admin.token]) {
            assert.equal((await api("PUT", "/auth/grad-term", { token, body })).status, 403);
        }
        for (const token of [u.student1.token, u.faculty1.token, u.approver1.token]) {
            assert.equal((await api("PUT", `/admin/students/${g.student.userId}/grad-term`, { token, body })).status, 403);
            assert.equal((await api("GET", "/admin/settings/at-risk", { token })).status, 403);
        }
    });

    test("the at-risk limit is admin-set and changes who is flagged", async () => {
        await api("PUT", "/auth/grad-term", { token: g.student.token, body: { season: g.earliest.season, year: g.earliest.year } });
        assert.equal((await api("PUT", "/admin/settings/at-risk", { token: u.admin.token, body: { limit: 0 } })).status, 400);
        assert.equal((await api("PUT", "/admin/settings/at-risk", { token: u.admin.token, body: { limit: 30.25 } })).status, 400);
        const high = await api("PUT", "/admin/settings/at-risk", { token: u.admin.token, body: { limit: 100 } });
        assert.equal(high.status, 200);
        assert.equal((await api("GET", "/admin/settings/at-risk", { token: u.admin.token })).body.limit, 100);
        const row = await listRow(g.student.userId);
        assert.equal(row.atRisk, row.perSemester > 100);
        await api("PUT", "/admin/settings/at-risk", { token: u.admin.token, body: { limit: 30 } });
        assert.equal((await listRow(g.student.userId)).atRisk, true);
    });

    test("the dashboard counts graduation cohorts without naming anyone", async () => {
        const stats = (await api("GET", "/admin/statistics", { token: u.admin.token })).body;
        assert.ok(Array.isArray(stats.graduation.cohorts));
        for (const c of stats.graduation.cohorts) {
            if (c.students === "<5") {
                assert.equal(c.met, null);
                assert.equal(c.atRisk, null);
            } else {
                assert.ok(c.students >= 5);
            }
        }
        assert.ok(stats.graduation.notSet === "<5" || typeof stats.graduation.notSet === "number");
        assert.ok(!JSON.stringify(stats.graduation).includes("grad1"), "no names or emails");
    });

    test("the data page shows the graduation columns and history", async () => {
        const student = await api("GET", `/admin/data/student?search=${encodeURIComponent(email("grad1"))}`, { token: u.admin.token });
        assert.ok(student.body.columns.some((c) => c.key === "Grad_Season"));
        const history = await api("GET", "/admin/data/grad_term_history", { token: u.admin.token });
        assert.equal(history.status, 200);
        assert.ok(history.body.total >= 5);
    });
});

// =============================================================================
// Admin password reset (A1)
// =============================================================================
describe("Admin password reset", () => {
    const reset = {};          // reset.student / reset.faculty = login body
    const NEW_PASSWORD = "Chosen!Pass26";

    before(async () => {
        for (const [name, role] of [["reset1", "student"], ["reset2", "faculty"]]) {
            const res = await signup(name, role, role === "faculty" ? { department: "Biology" } : {});
            assert.equal(res.status, 201, JSON.stringify(res.body));
        }
        reset.student = await login("reset1");
        reset.faculty = await login("reset2");
        // Tokens carry whole seconds; make sure the reset lands in a later second
        await new Promise((r) => setTimeout(r, 1100));
    });

    test("only admins can reset passwords", async () => {
        for (const token of [u.student1.token, u.faculty1.token, u.approver1.token]) {
            assert.equal((await api("POST", `/admin/users/${reset.student.userId}/reset-password`, { token })).status, 403);
        }
    });

    test("an admin cannot reset their own or another admin's password", async () => {
        assert.equal((await api("POST", `/admin/users/${u.admin.userId}/reset-password`, { token: u.admin.token })).status, 400);
        const { rows } = await db.query(
            `INSERT INTO users ("First_Name", "Last_Name", "Email", "Password_Hash", "Role") VALUES ('Test', 'Admintwo', $1, $2, 'admin') RETURNING "User_ID"`,
            [email("admin2"), await hashPassword(PASSWORD)]
        );
        assert.equal((await api("POST", `/admin/users/${rows[0].User_ID}/reset-password`, { token: u.admin.token })).status, 403);
        assert.equal((await api("POST", "/admin/users/999999/reset-password", { token: u.admin.token })).status, 404);
        assert.equal((await api("POST", "/admin/users/abc/reset-password", { token: u.admin.token })).status, 400);
    });

    test("a reset gives a one-time temporary password and signs the person out", async () => {
        const res = await api("POST", `/admin/users/${reset.student.userId}/reset-password`, { token: u.admin.token });
        assert.equal(res.status, 200, JSON.stringify(res.body));
        assert.equal(res.headers.get("cache-control"), "no-store");
        const temp = res.body.temporaryPassword;
        assert.equal(require("../utils/passwordPolicy").validatePassword(temp), null, "meets the password rules");
        reset.studentTemp = temp;

        // Old session and old password stop working
        assert.equal((await api("GET", "/auth/me", { token: reset.student.token })).status, 401);
        assert.equal((await api("POST", "/auth/login", { body: { email: email("reset1"), password: PASSWORD } })).status, 401);

        // Stored as a bcrypt hash, never in plain text
        const { rows } = await db.query('SELECT "Password_Hash", "Must_Change_Password" FROM users WHERE "User_ID" = $1', [reset.student.userId]);
        assert.notEqual(rows[0].Password_Hash, temp);
        assert.equal(rows[0].Must_Change_Password, true);

        // The Users list shows the account is on a temporary password
        const users = await api("GET", "/admin/users", { token: u.admin.token });
        assert.equal(users.body.users.find((x) => x.User_ID === reset.student.userId).Must_Change_Password, true);
    });

    test("with a temporary password only 'change password' and 'me' work", async () => {
        const temp = await login("reset1", reset.studentTemp);
        assert.equal(temp.mustChangePassword, true);

        const blocked = await api("GET", "/opportunity/approved", { token: temp.token });
        assert.equal(blocked.status, 403);
        assert.equal(blocked.body.code, "PASSWORD_CHANGE_REQUIRED");

        const me = await api("GET", "/auth/me", { token: temp.token });
        assert.equal(me.status, 200);
        assert.equal(me.body.mustChangePassword, true);

        const changed = await api("POST", "/auth/change-password", {
            token: temp.token, body: { currentPassword: reset.studentTemp, newPassword: NEW_PASSWORD },
        });
        assert.equal(changed.status, 200, JSON.stringify(changed.body));
        assert.equal((await api("GET", "/opportunity/approved", { token: changed.body.token })).status, 200);

        const again = await login("reset1", NEW_PASSWORD);
        assert.equal(again.mustChangePassword, false);
    });

    test("faculty passwords can be reset too", async () => {
        const res = await api("POST", `/admin/users/${reset.faculty.userId}/reset-password`, { token: u.admin.token });
        assert.equal(res.status, 200);
        const temp = await login("reset2", res.body.temporaryPassword);
        assert.equal(temp.role, "faculty");
        assert.equal((await api("GET", "/opportunity/my-submissions", { token: temp.token })).body.code, "PASSWORD_CHANGE_REQUIRED");
    });
});

// =============================================================================
// Server hardening
// =============================================================================
describe("Server hardening", () => {
    test("health check reports the database as connected", async () => {
        const res = await api("GET", "/health");
        assert.equal(res.status, 200);
        assert.equal(res.body.database, "connected");
    });

    test("every API request is rate limited, writes per user as well", async () => {
        const policy = (res) => res.headers.get("ratelimit-policy") || "";
        // General limit: 300 per 5 minutes (x100 in tests) on any API request
        assert.match(policy(await api("GET", "/auth/me", { token: u.student1.token })), /w=300/);
        // Per-user write limits (1 hour windows)
        assert.match(policy(await api("POST", "/opportunity/create", { token: u.faculty1.token, body: {} })), /w=3600/);
        assert.match(policy(await api("POST", "/communication/999999", { token: u.faculty1.token, body: { message: "Hi" } })), /w=3600/);
        assert.match(policy(await api("POST", "/opportunity/register/999999", { token: u.student1.token })), /w=3600/);
        // Change password: 15-minute window
        assert.match(policy(await api("POST", "/auth/change-password", { token: u.student1.token, body: {} })), /w=900/);
    });

    test("security headers are set and the framework is not advertised", async () => {
        const res = await api("GET", "/health");
        assert.equal(res.headers.get("x-content-type-options"), "nosniff");
        assert.equal(res.headers.get("x-powered-by"), null);
    });

    test("malformed JSON gets a clean 400, unknown routes a JSON 404", async () => {
        const bad = await api("POST", "/auth/login", { raw: "{not json" });
        assert.equal(bad.status, 400);
        const missing = await api("GET", "/does-not-exist");
        assert.equal(missing.status, 404);
        assert.equal(typeof missing.body.message, "string");
    });
});
