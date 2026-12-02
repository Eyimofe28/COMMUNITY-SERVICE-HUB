// =============================================================================
// A student's total service hours (student."Service_Hours_Total")
// -----------------------------------------------------------------------------
// The total is STORED so every page (Service Progress, Student Hours, at risk,
// statistics) reads the same number. It is always recalculated from scratch -
// never "+= hours" - so saving twice cannot double-count:
//
//   total = hours of opportunities the student attended
//         + verified hours credited by the office that are not removed (V1)
//
// Call recalculateServiceHours whenever attendance or a credit changes, inside
// the same transaction as that change.
// =============================================================================

// Largest total the column can hold (numeric(5,2))
const MAX_TOTAL = 999.99;

async function recalculateServiceHours(runner, studentIds) {
    await runner.query(
        `UPDATE student s
         SET "Service_Hours_Total" =
               COALESCE((SELECT SUM(a."Hours_Earned") FROM attendance a
                         WHERE a."Student_ID" = s."User_ID" AND a."Attended"), 0)
             + COALESCE((SELECT SUM(c."Hours") FROM hour_credit c
                         WHERE c."Student_ID" = s."User_ID" AND c."Removed_At" IS NULL), 0)
         WHERE s."User_ID" = ANY($1::int[])`,
        [studentIds]
    );
}

// One student's credits, newest first. Admins get every credit (removed ones
// too, with who added / removed them); the student gets only active ones and
// no admin names - they show as "Credited by the Community Service office".
async function creditsFor(runner, studentId, { forAdmin = false } = {}) {
    const { rows } = await runner.query(
        `SELECT c."Credit_ID" AS id, c."Hours" AS hours, to_char(c."Earned_On", 'YYYY-MM-DD') AS "earnedOn",
                c."Note" AS note, c."Added_At" AS "addedAt",
                a."First_Name" || ' ' || a."Last_Name" AS "addedBy",
                c."Removed_At" AS "removedAt", r."First_Name" || ' ' || r."Last_Name" AS "removedBy",
                c."Removal_Reason" AS "removalReason"
         FROM hour_credit c
         LEFT JOIN users a ON a."User_ID" = c."Added_By"
         LEFT JOIN users r ON r."User_ID" = c."Removed_By"
         WHERE c."Student_ID" = $1 ${forAdmin ? "" : 'AND c."Removed_At" IS NULL'}
         ORDER BY c."Earned_On" DESC, c."Credit_ID" DESC`,
        [studentId]
    );
    return rows.map((c) =>
        forAdmin
            ? { ...c, hours: Number(c.hours), removed: c.removedAt !== null }
            : { id: c.id, hours: Number(c.hours), earnedOn: c.earnedOn, note: c.note, addedAt: c.addedAt }
    );
}

// Sum of the credits that still count
const activeCreditHours = (credits) =>
    Math.round(credits.filter((c) => !c.removed).reduce((sum, c) => sum + c.hours, 0) * 100) / 100;

module.exports = { recalculateServiceHours, creditsFor, activeCreditHours, MAX_TOTAL };
