// =============================================================================
// Student Hours (admins only) - each student's completed service hours
// -----------------------------------------------------------------------------
// The office uses this for graduation clearance. Individual records are shown
// to admins only (the statistics dashboard stays grouped / anonymous).
//
//   GET /api/admin/students/hours        every student: requirement, hours, %, status
//   GET /api/admin/students/:id/hours    one student's full record (every
//                                        registration with its attendance)
//
// Hours come from student."Service_Hours_Total" - the same total the student
// sees on Service Progress - and the requirement from requiredHoursFor()
// (standard, or transfer once an admin confirmed it). The total includes
// verified hours credited by the office (V1): the list gives each student's
// creditedHours, the record every credit (removed ones too).
//
// Graduation term (G1): each student also carries their expected graduation
// term, the Spring/Fall semesters left, the hours still needed per semester,
// and two flags - atRisk (needs more per semester than the admin-set limit)
// and termPassed (term over, requirement not met). recentMoves lists every
// change of term in the last RECENT_MOVE_DAYS days, so the page can show who
// moved into or out of a graduation term.
// =============================================================================

const db = require("../config/db");
const { getRequiredHours, requiredHoursFor, getSemesterBounds, getAtRiskLimit } = require("../utils/settings");
const { gradTerm, riskOf, RECENT_MOVE_DAYS } = require("../utils/gradTerm");
const { todayOnCampus } = require("../utils/dates");
const { creditsFor, activeCreditHours } = require("../utils/serviceHours");

const num = (v) => (v === null || v === undefined ? 0 : Number(v));

// "met" when hours >= requirement, "none" with no hours, otherwise "in_progress"
const statusOf = (hours, required) => (hours >= required ? "met" : hours > 0 ? "in_progress" : "none");

// Graduation fields for one student (term, semesters left, at risk...)
const graduationOf = (row, hours, requiredHours, limit, bounds) => {
    const term = gradTerm(row.gradSeason, row.gradYear);
    return { gradTerm: term, ...riskOf({ hours, required: requiredHours, term, limit, bounds }) };
};

// Changes of graduation term in the last RECENT_MOVE_DAYS days (newest first);
// the first entry of a student who had no term before is not a "move"
async function recentMoves() {
    const { rows } = await db.query(
        `SELECT h."Student_ID" AS "userId", u."First_Name" AS "firstName", u."Last_Name" AS "lastName",
                h."Old_Season", h."Old_Year", h."New_Season", h."New_Year", h."Changed_At" AS "changedAt",
                (h."Changed_By" = h."Student_ID") AS "byStudent"
         FROM grad_term_history h JOIN users u ON u."User_ID" = h."Student_ID"
         WHERE h."Changed_At" >= now() - make_interval(days => $1) AND h."Old_Season" IS NOT NULL
         ORDER BY h."Changed_At" DESC`,
        [RECENT_MOVE_DAYS]
    );
    return rows.map((r) => ({
        userId: r.userId,
        firstName: r.firstName,
        lastName: r.lastName,
        from: gradTerm(r.Old_Season, r.Old_Year),
        to: gradTerm(r.New_Season, r.New_Year),
        changedAt: r.changedAt,
        byStudent: r.byStudent,
    }));
}

exports.listStudentHours = async (req, res) => {
    try {
        const requirements = await getRequiredHours();
        const { rows } = await db.query(
            `SELECT u."User_ID" AS "userId", u."First_Name" AS "firstName", u."Last_Name" AS "lastName",
                    u."Email" AS email, u."Account_Status" AS "accountStatus",
                    s."Transfer_Status" AS "transferStatus", s."Service_Hours_Total" AS hours,
                    s."Grad_Season" AS "gradSeason", s."Grad_Year" AS "gradYear",
                    COALESCE((SELECT SUM(c."Hours") FROM hour_credit c
                              WHERE c."Student_ID" = s."User_ID" AND c."Removed_At" IS NULL), 0) AS "creditedHours",
                    COUNT(a.*) FILTER (WHERE a."Attended")::int AS attended,
                    COUNT(a.*) FILTER (WHERE NOT a."Attended")::int AS missed,
                    to_char(MAX(o."Date") FILTER (WHERE a."Attended"), 'YYYY-MM-DD') AS "lastServed"
             FROM student s
             JOIN users u ON u."User_ID" = s."User_ID"
             LEFT JOIN attendance a ON a."Student_ID" = s."User_ID"
             LEFT JOIN opportunity o ON o."Opportunity_ID" = a."Opportunity_ID"
             GROUP BY u."User_ID", s."User_ID"
             ORDER BY u."Last_Name", u."First_Name"`
        );
        const [bounds, limit, moves] = await Promise.all([getSemesterBounds(), getAtRiskLimit(), recentMoves()]);
        const students = rows.map(({ gradSeason, gradYear, ...r }) => {
            const hours = num(r.hours);
            const requiredHours = requiredHoursFor(r.transferStatus, requirements);
            const graduation = graduationOf({ gradSeason, gradYear }, hours, requiredHours, limit, bounds);
            // The latest move, if it brought the student into their current term
            const latest = moves.find((m) => m.userId === r.userId);
            return {
                ...r,
                hours,
                creditedHours: num(r.creditedHours),
                requiredHours,
                percent: Math.round((hours / requiredHours) * 1000) / 10, // may pass 100%
                status: statusOf(hours, requiredHours),
                ...graduation,
                movedIn: latest && latest.to && graduation.gradTerm && latest.to.key === graduation.gradTerm.key
                    ? { from: latest.from, changedAt: latest.changedAt, byStudent: latest.byStudent }
                    : null,
            };
        });
        return res.status(200).json({ requirements, atRiskLimit: limit, recentMoveDays: RECENT_MOVE_DAYS, recentMoves: moves, students });
    } catch (error) {
        console.error("List Student Hours Error:", error);
        return res.status(500).json({ message: "Server error loading student hours." });
    }
};

exports.getStudentHours = async (req, res) => {
    try {
        const userId = Number(req.params.userId);
        if (!Number.isInteger(userId) || userId <= 0) {
            return res.status(400).json({ message: "Invalid student." });
        }
        const { rows: found } = await db.query(
            `SELECT u."User_ID" AS "userId", u."First_Name" AS "firstName", u."Last_Name" AS "lastName",
                    u."Email" AS email, u."Account_Status" AS "accountStatus", u."Created_At" AS "memberSince",
                    s."Transfer_Status" AS "transferStatus", s."Service_Hours_Total" AS hours,
                    s."Grad_Season" AS "gradSeason", s."Grad_Year" AS "gradYear"
             FROM student s JOIN users u ON u."User_ID" = s."User_ID"
             WHERE s."User_ID" = $1`,
            [userId]
        );
        if (found.length === 0) {
            return res.status(404).json({ message: "Student not found." });
        }

        // Every registration with its attendance (if recorded)
        const { rows: records } = await db.query(
            `SELECT o."Opportunity_ID" AS "opportunityId", o."Title" AS title, o."Type" AS type, o."Date" AS date,
                    o."Start_Time" AS "startTime", o."End_Time" AS "endTime", o."Duration" AS duration,
                    o."Person_In_Charge" AS "personInCharge", o."Approval_Status" AS "approvalStatus",
                    a."Attended" AS attended, a."Hours_Earned" AS "hoursEarned"
             FROM registration r
             JOIN opportunity o ON o."Opportunity_ID" = r."Opportunity_ID"
             LEFT JOIN attendance a ON a."Opportunity_ID" = r."Opportunity_ID" AND a."Student_ID" = r."Student_ID"
             WHERE r."Student_ID" = $1
             ORDER BY o."Date" DESC, o."Start_Time" DESC`,
            [userId]
        );

        const today = todayOnCampus();
        const rowsOut = records.map((r) => ({
            ...r,
            duration: num(r.duration),
            hoursEarned: r.attended ? num(r.hoursEarned) : 0,
            // attended | missed | cancelled | awaiting (past, not recorded) | upcoming
            outcome:
                r.attended === true ? "attended"
                : r.attended === false ? "missed"
                : r.approvalStatus === "Cancelled" ? "cancelled"
                : r.date < today ? "awaiting"
                : "upcoming",
        }));

        const requirements = await getRequiredHours();
        const { gradSeason, gradYear, ...student } = found[0];
        const hours = num(student.hours);
        const requiredHours = requiredHoursFor(student.transferStatus, requirements);
        const [bounds, limit] = await Promise.all([getSemesterBounds(), getAtRiskLimit()]);

        // Every change of graduation term, newest first, with who made it
        const { rows: history } = await db.query(
            `SELECT h."Old_Season", h."Old_Year", h."New_Season", h."New_Year", h."Changed_At" AS "changedAt",
                    u."First_Name" || ' ' || u."Last_Name" AS "changedBy", u."Role" AS "changedByRole"
             FROM grad_term_history h LEFT JOIN users u ON u."User_ID" = h."Changed_By"
             WHERE h."Student_ID" = $1 ORDER BY h."Changed_At" DESC, h."History_ID" DESC`,
            [userId]
        );
        // Verified hours credited by the office, removed ones included (V1)
        const credits = await creditsFor(db, userId, { forAdmin: true });
        const creditedTotal = activeCreditHours(credits);

        // The stored total is recalculated from attendance and credits on every
        // save; this sum lets the page show the two agree.
        const recordedTotal = rowsOut.reduce((sum, r) => sum + r.hoursEarned, 0) + creditedTotal;

        return res.status(200).json({
            student: {
                ...student,
                hours,
                requiredHours,
                percent: Math.round((hours / requiredHours) * 1000) / 10,
                status: statusOf(hours, requiredHours),
                ...graduationOf({ gradSeason, gradYear }, hours, requiredHours, limit, bounds),
            },
            atRiskLimit: limit,
            gradTermHistory: history.map((h) => ({
                from: gradTerm(h.Old_Season, h.Old_Year),
                to: gradTerm(h.New_Season, h.New_Year),
                changedAt: h.changedAt,
                changedBy: h.changedBy,
                changedByRole: h.changedByRole,
            })),
            recordedTotal: Math.round(recordedTotal * 100) / 100,
            creditedTotal,
            credits,
            records: rowsOut,
        });
    } catch (error) {
        console.error("Get Student Hours Error:", error);
        return res.status(500).json({ message: "Server error loading the student's record." });
    }
};
