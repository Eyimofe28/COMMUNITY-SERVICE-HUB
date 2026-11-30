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
// (standard, or transfer once an admin confirmed it).
// =============================================================================

const db = require("../config/db");
const { getRequiredHours, requiredHoursFor } = require("../utils/settings");
const { todayOnCampus } = require("../utils/dates");

const num = (v) => (v === null || v === undefined ? 0 : Number(v));

// "met" when hours >= requirement, "none" with no hours, otherwise "in_progress"
const statusOf = (hours, required) => (hours >= required ? "met" : hours > 0 ? "in_progress" : "none");

exports.listStudentHours = async (req, res) => {
    try {
        const requirements = await getRequiredHours();
        const { rows } = await db.query(
            `SELECT u."User_ID" AS "userId", u."First_Name" AS "firstName", u."Last_Name" AS "lastName",
                    u."Email" AS email, u."Account_Status" AS "accountStatus",
                    s."Transfer_Status" AS "transferStatus", s."Service_Hours_Total" AS hours,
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
        const students = rows.map((r) => {
            const hours = num(r.hours);
            const requiredHours = requiredHoursFor(r.transferStatus, requirements);
            return {
                ...r,
                hours,
                requiredHours,
                percent: Math.round((hours / requiredHours) * 1000) / 10, // may pass 100%
                status: statusOf(hours, requiredHours),
            };
        });
        return res.status(200).json({ requirements, students });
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
                    s."Transfer_Status" AS "transferStatus", s."Service_Hours_Total" AS hours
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
        const student = found[0];
        const hours = num(student.hours);
        const requiredHours = requiredHoursFor(student.transferStatus, requirements);
        // The stored total is recalculated from attendance on every save; this
        // sum lets the page show the two agree.
        const recordedTotal = rowsOut.reduce((sum, r) => sum + r.hoursEarned, 0);

        return res.status(200).json({
            student: {
                ...student,
                hours,
                requiredHours,
                percent: Math.round((hours / requiredHours) * 1000) / 10,
                status: statusOf(hours, requiredHours),
            },
            recordedTotal: Math.round(recordedTotal * 10) / 10,
            records: rowsOut,
        });
    } catch (error) {
        console.error("Get Student Hours Error:", error);
        return res.status(500).json({ message: "Server error loading the student's record." });
    }
};
