// =============================================================================
// App settings stored in the app_settings table (key -> text value)
// -----------------------------------------------------------------------------
// Admins change these from the Admin Dashboard, so they take effect immediately
// without editing files or restarting the server.
//
//   require_approval_student / require_approval_faculty
//       "true" = new accounts of that role wait for an admin's approval
//   office_contact
//       who users are told to contact in the approval messages
//   semester_bounds
//       "springEnd,summerEnd" months (default "5,7"): how the statistics
//       dashboard splits the year into Spring / Summer / Fall (migration 011)
//   max_capacity
//       most students one opportunity can take (migration 010); "Max students"
//       left empty on the form stores this number
//   at_risk_hours_per_semester
//       a student is "at risk" when the hours they still need, spread over the
//       semesters left before their graduation term, exceed this (migration 013)
//   required_hours_standard / required_hours_transfer
//       service hours students need (migration 009); transfer applies only to
//       students whose transfer status an admin has confirmed
//
// REUSABILITY: used by signup/login (authController) and the admin endpoints.
// =============================================================================

const db = require("../config/db");

// Used if a setting is missing (e.g. before migration 002 has run)
const DEFAULTS = {
    require_approval_student: "false",
    require_approval_faculty: "false",
    office_contact: "Community Service office",
    required_hours_standard: "60",
    required_hours_transfer: "40",
    max_capacity: "150",
    semester_bounds: "5,7",
    at_risk_hours_per_semester: "30",
};

// Highest maximum an admin can choose (the Capacity column's CHECK, migration 004)
const MAX_CAPACITY_CEILING = 500;

// Limits for the required hours an admin can set (half-hour steps)
const MIN_REQUIRED_HOURS = 1;
const MAX_REQUIRED_HOURS = 500;

// Reads one setting; `runner` can be a transaction client instead of the pool
async function getSetting(key, runner = db) {
    const { rows } = await runner.query('SELECT "Value" FROM app_settings WHERE "Key" = $1', [key]);
    return rows.length ? rows[0].Value : DEFAULTS[key];
}

async function setSetting(key, value, runner = db) {
    await runner.query(
        `INSERT INTO app_settings ("Key", "Value", "Updated_At") VALUES ($1, $2, now())
         ON CONFLICT ("Key") DO UPDATE SET "Value" = EXCLUDED."Value", "Updated_At" = now()`,
        [key, String(value)]
    );
}

// Whether new accounts of a role ("student" / "faculty") need approval
async function requiresApproval(role, runner = db) {
    return (await getSetting(`require_approval_${role}`, runner)) === "true";
}

// { student: true/false, faculty: true/false }
async function getApprovalSettings() {
    return {
        student: await requiresApproval("student"),
        faculty: await requiresApproval("faculty"),
    };
}

const getOfficeContact = () => getSetting("office_contact");

// Semester boundaries: { springEndMonth, summerEndMonth }
async function getSemesterBounds(runner = db) {
    const [springEndMonth, summerEndMonth] = String(await getSetting("semester_bounds", runner)).split(",").map(Number);
    return { springEndMonth, summerEndMonth };
}

// Most students one opportunity can take
const getMaxCapacity = async (runner = db) => Number(await getSetting("max_capacity", runner));

const isValidMaxCapacity = (value) =>
    Number.isInteger(value) && value >= 1 && value <= MAX_CAPACITY_CEILING;

// { standard: 60, transfer: 40 } as numbers
async function getRequiredHours(runner = db) {
    return {
        standard: Number(await getSetting("required_hours_standard", runner)),
        transfer: Number(await getSetting("required_hours_transfer", runner)),
    };
}

// At-risk limit: hours per remaining semester (half-hour steps, 1-100)
const MAX_AT_RISK_LIMIT = 100;
const getAtRiskLimit = async (runner = db) => Number(await getSetting("at_risk_hours_per_semester", runner));
const isValidAtRiskLimit = (value) =>
    typeof value === "number" && Number.isFinite(value) && value >= 1 && value <= MAX_AT_RISK_LIMIT && Number.isInteger(value * 2);

// The requirement for one student: transfer only once an admin confirmed it
const requiredHoursFor = (transferStatus, requirements) =>
    transferStatus === "confirmed" ? requirements.transfer : requirements.standard;

// Valid required hours: a number from MIN to MAX in half-hour steps
const isValidRequiredHours = (value) =>
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= MIN_REQUIRED_HOURS &&
    value <= MAX_REQUIRED_HOURS &&
    Number.isInteger(value * 2);

module.exports = {
    getSetting,
    setSetting,
    requiresApproval,
    getApprovalSettings,
    getOfficeContact,
    getRequiredHours,
    requiredHoursFor,
    isValidRequiredHours,
    MIN_REQUIRED_HOURS,
    MAX_REQUIRED_HOURS,
    getMaxCapacity,
    isValidMaxCapacity,
    MAX_CAPACITY_CEILING,
    getSemesterBounds,
    getAtRiskLimit,
    isValidAtRiskLimit,
    MAX_AT_RISK_LIMIT,
};
