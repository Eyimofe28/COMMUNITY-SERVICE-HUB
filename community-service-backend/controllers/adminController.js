const db = require("../config/db");
const { validatePassword, hashPassword, generatePassword } = require("../utils/passwordPolicy");
const { normalizeEmail, validateName, validateEmail } = require("../utils/validation");
const { decideOpportunity, cancelApproved, cancellationReason } = require("./opportunityController");

// Reads "/:id" route parameters safely: a positive whole number, or null
const parseId = (value) => {
    const id = Number(value);
    return Number.isInteger(id) && id > 0 ? id : null;
};

// NOTE: The FIRST admin is created from the server with `npm run make-admin`
// (see community-service-backend/scripts/make-admin.js). There is intentionally
// no public HTTP endpoint for creating an admin without being logged in.

// List all admins
exports.getAdmins = async (req, res) => {
    try {
        const { rows } = await db.query(
            `SELECT "User_ID", "First_Name", "Last_Name", "Email" FROM users
             WHERE "Role" = 'admin' ORDER BY "Last_Name", "First_Name"`
        );

        return res.status(200).json({
            message: "Admins retrieved successfully.",
            admins: rows
        });
    } catch (error) {
        console.error("Get Admins Error:", error);
        return res.status(500).json({ message: "Server error retrieving admins." });
    }
};

// Create additional admins (ADMIN → ADMIN)
exports.createAdmin = async (req, res) => {
    try {
        const { email, password, firstName, lastName } = req.body;

        if (!email || !password || !firstName || !lastName) {
            return res.status(400).json({ message: "Missing required fields." });
        }

        const normalizedEmail = normalizeEmail(email);

        const inputError =
            validateName(firstName, "First name") ||
            validateName(lastName, "Last name") ||
            validateEmail(normalizedEmail) ||
            validatePassword(password);

        if (inputError) {
            return res.status(400).json({ message: inputError });
        }

        const { rows: existing } = await db.query(
            'SELECT "User_ID" FROM users WHERE "Email" = $1',
            [normalizedEmail]
        );
        if (existing.length > 0) {
            return res.status(409).json({ message: "An account with this email already exists." });
        }

        const hashed = await hashPassword(password);

        await db.query(
            `INSERT INTO users ("First_Name", "Last_Name", "Email", "Password_Hash", "Role")
             VALUES ($1, $2, $3, $4, 'admin')`,
            [firstName, lastName, normalizedEmail, hashed]
        );

        return res.status(201).json({ message: "Admin created successfully." });

    } catch (error) {
        console.error("Create Admin Error:", error);
        return res.status(500).json({ message: "Server error creating admin." });
    }
};

// Remove an admin account (used to hand off / revoke admin access).
// The last remaining admin can never be removed.
exports.removeAdmin = async (req, res) => {
    try {
        const targetId = Number(req.params.userId);

        const { rows: target } = await db.query(
            `SELECT "User_ID" FROM users WHERE "User_ID" = $1 AND "Role" = 'admin'`,
            [targetId]
        );

        if (target.length === 0) {
            return res.status(404).json({ message: "Admin not found." });
        }

        const { rows: [{ adminCount }] } = await db.query(
            `SELECT COUNT(*)::int AS "adminCount" FROM users WHERE "Role" = 'admin'`
        );

        if (adminCount <= 1) {
            return res.status(409).json({
                message: "You cannot remove the last admin. Add another admin first."
            });
        }

        await db.query(`DELETE FROM users WHERE "User_ID" = $1 AND "Role" = 'admin'`, [targetId]);

        return res.status(200).json({
            message: "Admin removed successfully.",
            removedSelf: targetId === req.user.userId
        });

    } catch (error) {
        console.error("Remove Admin Error:", error);
        return res.status(500).json({ message: "Server error removing admin." });
    }
};

// Get all users (faculty rows include Approver and Faculty_Dept for the Users list)
exports.getAllUsers = async (req, res) => {
    try {
        const { rows } = await db.query(
            `SELECT u."User_ID", u."First_Name", u."Last_Name", u."Email", u."Role", u."Account_Status",
                    u."Created_At", u."Must_Change_Password", f."Approver", f."Faculty_Dept", s."Transfer_Status"
             FROM users u
             LEFT JOIN faculty f ON f."User_ID" = u."User_ID"
             LEFT JOIN student s ON s."User_ID" = u."User_ID"
             ORDER BY u."Role", u."Last_Name", u."First_Name"`
        );

        return res.status(200).json({
            message: "All users retrieved successfully.",
            users: rows
        });
    } catch (error) {
        console.error("Admin getAllUsers Error:", error);
        return res.status(500).json({ message: "Server error retrieving users." });
    }
};

// Reset a student's or faculty member's password (A1). POST /admin/users/:userId/reset-password
// For someone who forgot their password: the server makes a random temporary
// password, shows it to the admin ONCE (it is never stored in plain text or
// logged), and the person must choose their own at their next login (see
// authMiddleware). Every browser they were logged in on is signed out.
// Admin accounts are excluded, so one admin cannot take over another's account;
// an admin uses Change password in Settings, or the server's make-admin script.
exports.resetUserPassword = async (req, res) => {
    try {
        const userId = parseId(req.params.userId);
        if (!userId) {
            return res.status(400).json({ message: "Invalid user." });
        }
        if (userId === req.user.userId) {
            return res.status(400).json({ message: "Use Change password in Settings for your own account." });
        }

        const { rows } = await db.query(
            'SELECT "User_ID", "First_Name", "Last_Name", "Email", "Role" FROM users WHERE "User_ID" = $1',
            [userId]
        );
        if (rows.length === 0) {
            return res.status(404).json({ message: "User not found." });
        }
        const user = rows[0];
        if (user.Role === "admin") {
            return res.status(403).json({
                message: "Admin passwords can't be reset here. The admin can use Change password in Settings, or the make-admin script on the server.",
            });
        }

        const temporaryPassword = generatePassword();
        // Same rule as a normal change: tokens issued before this second stop working
        const changedAt = new Date(Math.floor(Date.now() / 1000) * 1000);
        await db.query(
            `UPDATE users SET "Password_Hash" = $1, "Password_Changed_At" = $2, "Must_Change_Password" = TRUE
             WHERE "User_ID" = $3`,
            [await hashPassword(temporaryPassword), changedAt, userId]
        );

        // The temporary password must not be kept by a browser or proxy cache
        res.set("Cache-Control", "no-store");
        return res.status(200).json({
            message: `Password reset for ${user.First_Name} ${user.Last_Name}. They will choose a new one when they log in.`,
            temporaryPassword,
            user: { userId: user.User_ID, firstName: user.First_Name, lastName: user.Last_Name, email: user.Email },
        });
    } catch (error) {
        console.error("Reset Password Error:", error);
        return res.status(500).json({ message: "Server error resetting the password." });
    }
};

// Get all opportunities (with faculty info)
exports.getAllOpportunities = async (req, res) => {
    try {
        const { rows } = await db.query(
            `SELECT
                o."Opportunity_ID",
                o."Title",
                o."Description",
                o."Date",
                o."Start_Time",
                o."End_Time",
                o."Duration",
                o."Location",
                o."Type",
                o."Person_In_Charge",
                o."Approval_Status",
                o."Rejection_Reason",
                o."Cancellation_Reason",
                o."Capacity",
                (SELECT COUNT(*)::int FROM registration r
                 WHERE r."Opportunity_ID" = o."Opportunity_ID") AS "Registered_Count",
                o."Faculty_ID",
                o."Approver_ID",
                uf."First_Name" AS "Faculty_First_Name",
                uf."Last_Name" AS "Faculty_Last_Name",
                ua."First_Name" AS "Approver_First_Name",
                ua."Last_Name" AS "Approver_Last_Name"
             FROM opportunity o
             LEFT JOIN users uf ON o."Faculty_ID" = uf."User_ID"
             LEFT JOIN users ua ON o."Approver_ID" = ua."User_ID"
             ORDER BY o."Date" DESC, o."Start_Time" DESC`
        );

        return res.status(200).json({
            message: "All opportunities retrieved successfully.",
            opportunities: rows
        });
    } catch (error) {
        console.error("Admin getAllOpportunities Error:", error);
        return res.status(500).json({ message: "Server error retrieving opportunities." });
    }
};

// Get all communications (full log)
exports.getAllCommunications = async (req, res) => {
    try {
        const { rows } = await db.query(
            `SELECT
                c."Communication_ID",
                c."Opportunity_ID",
                o."Title" AS "Opportunity_Title",
                c."Faculty_ID",
                uf."First_Name" AS "Faculty_First_Name",
                uf."Last_Name" AS "Faculty_Last_Name",
                c."Message_Content",
                c."Timestamp"
             FROM communication c
             LEFT JOIN opportunity o ON c."Opportunity_ID" = o."Opportunity_ID"
             LEFT JOIN users uf ON c."Faculty_ID" = uf."User_ID"
             ORDER BY c."Timestamp" DESC`
        );

        return res.status(200).json({
            message: "All communications retrieved successfully.",
            communications: rows
        });
    } catch (error) {
        console.error("Admin getAllCommunications Error:", error);
        return res.status(500).json({ message: "Server error retrieving communications." });
    }
};

// Get all registrations (log of who registered for what)
exports.getAllRegistrations = async (req, res) => {
    try {
        const { rows } = await db.query(
            `SELECT
                r."Registration_ID",
                r."Student_ID",
                us."First_Name" AS "Student_First_Name",
                us."Last_Name" AS "Student_Last_Name",
                us."Email" AS "Student_Email",
                r."Opportunity_ID",
                o."Title" AS "Opportunity_Title",
                r."Registration_Status"
             FROM registration r
             LEFT JOIN users us ON r."Student_ID" = us."User_ID"
             LEFT JOIN opportunity o ON r."Opportunity_ID" = o."Opportunity_ID"
             ORDER BY r."Registration_ID" DESC`
        );

        return res.status(200).json({
            message: "All registrations retrieved successfully.",
            registrations: rows
        });
    } catch (error) {
        console.error("Admin getAllRegistrations Error:", error);
        return res.status(500).json({ message: "Server error retrieving registrations." });
    }
};

// Get all attendance records
exports.getAllAttendance = async (req, res) => {
    try {
        const { rows } = await db.query(
            `SELECT
                a."Attendance_ID",
                a."Student_ID",
                us."First_Name" AS "Student_First_Name",
                us."Last_Name" AS "Student_Last_Name",
                us."Email" AS "Student_Email",
                a."Opportunity_ID",
                o."Title" AS "Opportunity_Title",
                a."Attended",
                a."Hours_Earned"
             FROM attendance a
             LEFT JOIN users us ON a."Student_ID" = us."User_ID"
             LEFT JOIN opportunity o ON a."Opportunity_ID" = o."Opportunity_ID"
             ORDER BY a."Attendance_ID" DESC`
        );

        return res.status(200).json({
            message: "All attendance records retrieved successfully.",
            attendance: rows
        });
    } catch (error) {
        console.error("Admin getAllAttendance Error:", error);
        return res.status(500).json({ message: "Server error retrieving attendance." });
    }
};

// Promote/demote faculty to/from approver
exports.setFacultyApproverStatus = async (req, res) => {
    try {
        const facultyUserId = parseId(req.params.userId);
        const { approver } = req.body;  // true / false

        if (!facultyUserId || typeof approver !== "boolean") {
            return res.status(400).json({ message: "Send a valid faculty member and approver: true or false." });
        }

        // Ensure faculty exists
        const { rows } = await db.query(
            'SELECT * FROM faculty WHERE "User_ID" = $1',
            [facultyUserId]
        );

        if (rows.length === 0) {
            return res.status(404).json({ message: "Faculty not found." });
        }

        await db.query(
            'UPDATE faculty SET "Approver" = $1 WHERE "User_ID" = $2',
            [!!approver, facultyUserId]
        );

        return res.status(200).json({
            message: `Faculty approver status updated to ${approver ? "TRUE" : "FALSE"}.`
        });

    } catch (error) {
        console.error("Admin setFacultyApproverStatus Error:", error);
        return res.status(500).json({ message: "Server error updating approver status." });
    }
};

// PATCH /api/admin/opportunity/:id/approve  -  admin approves (M2)
// Same rules as approvers (utils: decideOpportunity); the admin is recorded as
// the decider in Approver_ID (allowed since migration 003).
exports.adminApproveOpportunity = async (req, res) => {
    try {
        const { code, body } = await decideOpportunity({
            opportunityId: parseId(req.params.id),
            deciderId: req.user.userId,
            status: "Approved",
        });
        return res.status(code).json(body);
    } catch (error) {
        console.error("Admin Approve Opportunity Error:", error);
        return res.status(500).json({ message: "Server error approving opportunity." });
    }
};

// PATCH /api/admin/opportunity/:id/reject  -  admin rejects (M2)
// Body: { reason } (rejectionReason is accepted too)
exports.adminRejectOpportunity = async (req, res) => {
    try {
        const { code, body } = await decideOpportunity({
            opportunityId: parseId(req.params.id),
            deciderId: req.user.userId,
            status: "Rejected",
            rejectionReason: req.body.reason ?? req.body.rejectionReason,
        });
        return res.status(code).json(body);
    } catch (error) {
        console.error("Admin Reject Opportunity Error:", error);
        return res.status(500).json({ message: "Server error rejecting opportunity." });
    }
};

exports.adminAssignApprover = async (req, res) => {
    try {
        const opportunityId = req.params.id;
        const { approverUserId } = req.body;

        // Ensure faculty exists
        const { rows: fac } = await db.query(
            'SELECT "Approver" FROM faculty WHERE "User_ID" = $1',
            [approverUserId]
        );

        if (fac.length === 0 || fac[0].Approver !== true) {
            return res.status(400).json({
                message: "Target user is not a valid approver."
            });
        }

        await db.query(
            'UPDATE opportunity SET "Approver_ID" = $1 WHERE "Opportunity_ID" = $2',
            [approverUserId, opportunityId]
        );

        return res.status(200).json({ message: "Approver assigned successfully." });

    } catch (error) {
        console.error("Admin Assign Approver Error:", error);
        return res.status(500).json({ message: "Server error assigning approver." });
    }
};

exports.adminAssignFaculty = async (req, res) => {
    try {
        const opportunityId = req.params.id;
        const { facultyUserId } = req.body;

        const { rows: fac } = await db.query(
            'SELECT * FROM faculty WHERE "User_ID" = $1',
            [facultyUserId]
        );

        if (fac.length === 0) {
            return res.status(404).json({ message: "Faculty not found." });
        }

        await db.query(
            'UPDATE opportunity SET "Faculty_ID" = $1 WHERE "Opportunity_ID" = $2',
            [facultyUserId, opportunityId]
        );

        return res.status(200).json({ message: "Opportunity assigned to new faculty member." });

    } catch (error) {
        console.error("Admin Assign Faculty Error:", error);
        return res.status(500).json({ message: "Server error assigning faculty." });
    }
};

// -----------------------------------------------------------------------------
// PATCH /api/admin/opportunity/:id/cancel  -  the office cancels an approved
// opportunity (any faculty member's) before it starts. Body: { reason }.
// Same rules as the faculty member's own Cancel; registered students see it as
// cancelled by the office, with the reason.
// -----------------------------------------------------------------------------
exports.adminCancelOpportunity = async (req, res) => {
    try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({ message: "Invalid opportunity." });
        }
        const reason = cancellationReason(req.body);
        if (!reason) {
            return res.status(400).json({ message: "Please give a reason for cancelling (3-500 characters)." });
        }
        const { rows } = await db.query(
            `SELECT "Opportunity_ID", "Title", "Approval_Status", "Date", "Start_Time"
             FROM opportunity WHERE "Opportunity_ID" = $1`,
            [id]
        );
        const { code, body } = await cancelApproved({ opp: rows[0] || null, reason, cancelledBy: req.user.userId });
        return res.status(code).json(body);
    } catch (error) {
        console.error("Admin Cancel Opportunity Error:", error);
        return res.status(500).json({ message: "Server error while cancelling the opportunity." });
    }
};
