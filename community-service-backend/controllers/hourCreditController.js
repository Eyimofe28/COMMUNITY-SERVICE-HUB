// =============================================================================
// Verified hours credited by the Community Service office (V1) - admins only
// -----------------------------------------------------------------------------
//   POST  /api/admin/students/:userId/hour-credits   add a credit
//         body: { hours: 12.5, earnedOn: "2025-11-20", note: "Paper log, Fall 2025" }
//   PATCH /api/admin/hour-credits/:creditId/remove   remove a credit
//         body: { reason: "Entered twice" }
//
// For hours a student earned outside the portal (e.g. on paper before the
// portal was used) that the office has checked. They count toward the
// student's total, clearance, at-risk status and engagement statistics, but
// not toward opportunity statistics (they did not come from an opportunity).
//
// Credits are never edited or deleted: a mistaken one is removed with a reason
// and stays in the student's history. The student's stored total is
// recalculated in the same transaction (utils/serviceHours.js).
//
// INPUT VALIDATION: hours 0.5 - 100 in half-hour steps; the date must be real,
// not in the future and not more than OLDEST_YEARS back; the note and the
// removal reason are 5 - 500 characters (the student can read the note).
// =============================================================================

const db = require("../config/db");
const { recalculateServiceHours, MAX_TOTAL } = require("../utils/serviceHours");
const { todayOnCampus, isValidDate } = require("../utils/dates");

const MIN_HOURS = 0.5;
const MAX_HOURS = 100;
const MIN_TEXT = 5;
const MAX_TEXT = 500;
const OLDEST_YEARS = 10;

const parseId = (value) => {
    const n = Number(value);
    return Number.isInteger(n) && n > 0 ? n : null;
};

// Trimmed text of MIN_TEXT - MAX_TEXT characters, or null
const readText = (value) => {
    const text = typeof value === "string" ? value.trim() : "";
    return text.length >= MIN_TEXT && text.length <= MAX_TEXT ? text : null;
};

// { hours, earnedOn, note } or { error }
function validateCredit(body, today = todayOnCampus()) {
    const raw = body?.hours;
    const hours = typeof raw === "string" && raw.trim() !== "" ? Number(raw) : raw;
    if (typeof hours !== "number" || !Number.isFinite(hours) || hours < MIN_HOURS || hours > MAX_HOURS || !Number.isInteger(hours * 2)) {
        return { error: `Hours must be between ${MIN_HOURS} and ${MAX_HOURS}, in half-hour steps.` };
    }
    const earnedOn = body?.earnedOn;
    if (!isValidDate(earnedOn)) {
        return { error: "Enter the date the hours were earned." };
    }
    if (earnedOn > today) {
        return { error: "The date the hours were earned can't be in the future." };
    }
    const oldest = `${Number(today.slice(0, 4)) - OLDEST_YEARS}${today.slice(4)}`;
    if (earnedOn < oldest) {
        return { error: `The date the hours were earned must be within the last ${OLDEST_YEARS} years.` };
    }
    const note = readText(body?.note);
    if (!note) {
        return { error: `Add a note (${MIN_TEXT} to ${MAX_TEXT} characters) saying how the hours were verified. The student can read it.` };
    }
    return { hours, earnedOn, note };
}

const hoursText = (h) => `${Number(h)} hour${Number(h) === 1 ? "" : "s"}`;

exports.addCredit = async (req, res) => {
    const studentId = parseId(req.params.userId);
    if (!studentId) {
        return res.status(400).json({ message: "Invalid student." });
    }
    const credit = validateCredit(req.body);
    if (credit.error) {
        return res.status(400).json({ message: credit.error });
    }

    const client = await db.connect();
    try {
        await client.query("BEGIN");
        // Lock the student so two credits added at once both count correctly
        const { rows } = await client.query(
            `SELECT s."Service_Hours_Total" AS total, u."First_Name", u."Last_Name"
             FROM student s JOIN users u ON u."User_ID" = s."User_ID"
             WHERE s."User_ID" = $1 FOR UPDATE OF s`,
            [studentId]
        );
        if (rows.length === 0) {
            await client.query("ROLLBACK");
            return res.status(404).json({ message: "Student not found." });
        }
        if (Number(rows[0].total) + credit.hours > MAX_TOTAL) {
            await client.query("ROLLBACK");
            return res.status(400).json({ message: `This would take the student's total above ${MAX_TOTAL} hours.` });
        }

        const { rows: added } = await client.query(
            `INSERT INTO hour_credit ("Student_ID", "Hours", "Earned_On", "Note", "Added_By")
             VALUES ($1, $2, $3, $4, $5) RETURNING "Credit_ID"`,
            [studentId, credit.hours, credit.earnedOn, credit.note, req.user.userId]
        );
        await recalculateServiceHours(client, [studentId]);
        await client.query("COMMIT");

        return res.status(201).json({
            message: `Added ${hoursText(credit.hours)} for ${rows[0].First_Name} ${rows[0].Last_Name}.`,
            creditId: added[0].Credit_ID,
        });
    } catch (error) {
        await client.query("ROLLBACK").catch(() => {});
        console.error("Add Hour Credit Error:", error);
        return res.status(500).json({ message: "Server error adding the hours. Nothing was saved." });
    } finally {
        client.release();
    }
};

exports.removeCredit = async (req, res) => {
    const creditId = parseId(req.params.creditId);
    if (!creditId) {
        return res.status(400).json({ message: "Invalid credit." });
    }
    const reason = readText(req.body?.reason);
    if (!reason) {
        return res.status(400).json({ message: `Give a reason for removing these hours (${MIN_TEXT} to ${MAX_TEXT} characters).` });
    }

    const client = await db.connect();
    try {
        await client.query("BEGIN");
        const { rows } = await client.query(
            `SELECT c."Student_ID", c."Hours", c."Removed_At", u."First_Name", u."Last_Name"
             FROM hour_credit c JOIN users u ON u."User_ID" = c."Student_ID"
             WHERE c."Credit_ID" = $1 FOR UPDATE OF c`,
            [creditId]
        );
        if (rows.length === 0) {
            await client.query("ROLLBACK");
            return res.status(404).json({ message: "Credit not found." });
        }
        const found = rows[0];
        if (found.Removed_At) {
            await client.query("ROLLBACK");
            return res.status(409).json({ message: "These hours were already removed." });
        }

        await client.query(
            `UPDATE hour_credit SET "Removed_At" = now(), "Removed_By" = $2, "Removal_Reason" = $3
             WHERE "Credit_ID" = $1`,
            [creditId, req.user.userId, reason]
        );
        await recalculateServiceHours(client, [found.Student_ID]);
        await client.query("COMMIT");

        return res.status(200).json({
            message: `Removed ${hoursText(found.Hours)} from ${found.First_Name} ${found.Last_Name}'s total.`,
        });
    } catch (error) {
        await client.query("ROLLBACK").catch(() => {});
        console.error("Remove Hour Credit Error:", error);
        return res.status(500).json({ message: "Server error removing the hours. Nothing was changed." });
    } finally {
        client.release();
    }
};

// Exported for tests
exports.validateCredit = validateCredit;
