// =============================================================================
// Expected graduation term (G1)
// -----------------------------------------------------------------------------
//   PUT /api/auth/grad-term                      the student sets their own
//   PUT /api/admin/students/:userId/grad-term    an admin corrects a student's
//   GET /api/admin/settings/at-risk              the at-risk limit
//   PUT /api/admin/settings/at-risk
//
// Body for both grad-term routes: { season: "Spring" | "Fall", year: 2027 },
// or { season: null, year: null } to clear it. Students choose from the
// current semester up to 6 years ahead; admins may also pick a past term.
//
// Every change is recorded in grad_term_history (old, new, who, when) in the
// same transaction, so the clearance list can show who recently moved.
// =============================================================================

const db = require("../config/db");
const { getSemesterBounds, getAtRiskLimit, isValidAtRiskLimit, setSetting, MAX_AT_RISK_LIMIT } = require("../utils/settings");
const { validateGradTerm, gradTerm } = require("../utils/gradTerm");

// Writes the change and its history row. Returns { student, term, changed }.
// `runner` must be a transaction client (the row is locked while it changes).
async function applyGradTerm(runner, studentId, season, year, changedBy) {
    const { rows } = await runner.query(
        `SELECT s."Grad_Season", s."Grad_Year", u."First_Name", u."Last_Name"
         FROM student s JOIN users u ON u."User_ID" = s."User_ID"
         WHERE s."User_ID" = $1 FOR UPDATE OF s`,
        [studentId]
    );
    if (rows.length === 0) return null;
    const before = rows[0];
    const changed = before.Grad_Season !== season || (before.Grad_Year ?? null) !== year;
    if (changed) {
        await runner.query('UPDATE student SET "Grad_Season" = $1, "Grad_Year" = $2 WHERE "User_ID" = $3', [season, year, studentId]);
        await runner.query(
            `INSERT INTO grad_term_history ("Student_ID", "Old_Season", "Old_Year", "New_Season", "New_Year", "Changed_By")
             VALUES ($1, $2, $3, $4, $5, $6)`,
            [studentId, before.Grad_Season, before.Grad_Year, season, year, changedBy]
        );
    }
    return { name: `${before.First_Name} ${before.Last_Name}`, term: gradTerm(season, year), changed };
}

// Reads and validates { season, year } from a request body
function readBody(body) {
    const season = body?.season ?? null;
    const year = body?.year === null || body?.year === undefined || body?.year === "" ? null : Number(body.year);
    return { season, year: Number.isNaN(year) ? undefined : year };
}

async function setGradTerm(req, res, { studentId, admin }) {
    const { season, year } = readBody(req.body);
    const error = validateGradTerm(season, year, { bounds: await getSemesterBounds(), admin });
    if (error) return res.status(400).json({ message: error });

    const client = await db.connect();
    try {
        await client.query("BEGIN");
        const result = await applyGradTerm(client, studentId, season, year, req.user.userId);
        if (!result) {
            await client.query("ROLLBACK");
            return res.status(404).json({ message: "Student not found." });
        }
        await client.query("COMMIT");
        const who = admin ? `${result.name}'s` : "Your";
        return res.status(200).json({
            message: !result.changed
                ? "Nothing changed."
                : result.term
                ? `${who} expected graduation is now ${result.term.label}.`
                : `${who} expected graduation was cleared.`,
            gradTerm: result.term,
        });
    } catch (err) {
        await client.query("ROLLBACK").catch(() => {});
        throw err;
    } finally {
        client.release();
    }
}

// PUT /api/auth/grad-term (students)
exports.updateMyGradTerm = async (req, res) => {
    try {
        return await setGradTerm(req, res, { studentId: req.user.userId, admin: false });
    } catch (error) {
        console.error("Update Grad Term Error:", error);
        return res.status(500).json({ message: "Server error saving your graduation term." });
    }
};

// PUT /api/admin/students/:userId/grad-term (admins)
exports.adminSetGradTerm = async (req, res) => {
    try {
        const studentId = Number(req.params.userId);
        if (!Number.isInteger(studentId) || studentId <= 0) {
            return res.status(400).json({ message: "Invalid student." });
        }
        return await setGradTerm(req, res, { studentId, admin: true });
    } catch (error) {
        console.error("Admin Grad Term Error:", error);
        return res.status(500).json({ message: "Server error saving the graduation term." });
    }
};

// GET /api/admin/settings/at-risk -> { limit, max }
exports.getAtRiskSetting = async (req, res) => {
    try {
        return res.status(200).json({ limit: await getAtRiskLimit(), max: MAX_AT_RISK_LIMIT });
    } catch (error) {
        console.error("Get At-Risk Error:", error);
        return res.status(500).json({ message: "Server error retrieving the at-risk limit." });
    }
};

// PUT /api/admin/settings/at-risk   Body: { limit: 1-100, half-hour steps }
exports.updateAtRiskSetting = async (req, res) => {
    try {
        const { limit } = req.body || {};
        if (!isValidAtRiskLimit(limit)) {
            return res.status(400).json({ message: `The limit must be from 1 to ${MAX_AT_RISK_LIMIT} hours, in half-hour steps.` });
        }
        await setSetting("at_risk_hours_per_semester", limit);
        return res.status(200).json({
            message: `Saved. Students who need more than ${limit} hours per remaining semester are flagged as at risk.`,
            limit,
        });
    } catch (error) {
        console.error("Update At-Risk Error:", error);
        return res.status(500).json({ message: "Server error saving the at-risk limit." });
    }
};

exports.applyGradTerm = applyGradTerm;
