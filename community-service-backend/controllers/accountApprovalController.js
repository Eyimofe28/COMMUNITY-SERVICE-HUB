// =============================================================================
// Account approval (P5a) - admin endpoints, mounted under /api/admin (admins only)
// -----------------------------------------------------------------------------
//   GET   /api/admin/settings/approval        current switches { student, faculty }
//   PUT   /api/admin/settings/approval        change one or both switches
//   GET   /api/admin/accounts?status=pending  pending (or declined) accounts
//   PATCH /api/admin/accounts/:userId/approve pending/declined -> approved
//   PATCH /api/admin/accounts/:userId/decline pending -> declined
//   POST  /api/admin/accounts/approve-all     every pending account -> approved
//   GET   /api/admin/settings/office-contact  who users are told to contact
//   PUT   /api/admin/settings/office-contact  change it
//
// Rules:
//   - A switch only affects NEW signups. Accounts already pending stay pending
//     until an admin approves them (individually or with "approve all").
//   - Declined accounts are kept (not deleted), so the user sees a clear message
//     and an admin can still change their mind and approve them later.
//   - Admin accounts are never part of this (they are always approved).
// =============================================================================

const db = require("../config/db");
const {
    getApprovalSettings,
    setSetting,
    getOfficeContact,
    getRequiredHours,
    isValidRequiredHours,
    MIN_REQUIRED_HOURS,
    MAX_REQUIRED_HOURS,
    getMaxCapacity,
    isValidMaxCapacity,
    MAX_CAPACITY_CEILING,
    getSemesterBounds,
} = require("../utils/settings");
const { isValidBounds, buildTerms, MONTHS } = require("../utils/semesters");

const STATUSES = ["pending", "declined"];

// Reads "/:userId" safely: a positive whole number, or null
const parseId = (value) => {
    const id = Number(value);
    return Number.isInteger(id) && id > 0 ? id : null;
};

// GET /api/admin/settings/approval
exports.getApprovalSettings = async (req, res) => {
    try {
        return res.status(200).json(await getApprovalSettings());
    } catch (error) {
        console.error("Get Approval Settings Error:", error);
        return res.status(500).json({ message: "Server error retrieving approval settings." });
    }
};

// PUT /api/admin/settings/approval   Body: { student?: boolean, faculty?: boolean }
exports.updateApprovalSettings = async (req, res) => {
    try {
        const changes = Object.entries(req.body || {}).filter(([role]) => ["student", "faculty"].includes(role));

        if (changes.length === 0 || changes.some(([, value]) => typeof value !== "boolean")) {
            return res.status(400).json({ message: "Send student and/or faculty as true or false." });
        }

        for (const [role, value] of changes) {
            await setSetting(`require_approval_${role}`, value);
        }

        return res.status(200).json({
            message: "Approval settings saved. They apply to new sign-ups.",
            ...(await getApprovalSettings()),
        });
    } catch (error) {
        console.error("Update Approval Settings Error:", error);
        return res.status(500).json({ message: "Server error saving approval settings." });
    }
};

// GET /api/admin/settings/office-contact
exports.getOfficeContact = async (req, res) => {
    try {
        return res.status(200).json({ officeContact: await getOfficeContact() });
    } catch (error) {
        console.error("Get Office Contact Error:", error);
        return res.status(500).json({ message: "Server error retrieving the office contact." });
    }
};

// PUT /api/admin/settings/office-contact   Body: { officeContact }
// Shown in the approval messages as "Contact the <officeContact>", e.g.
// "Community Service office" or "Community Service office (cs@mvsu.edu)".
exports.updateOfficeContact = async (req, res) => {
    try {
        const value = typeof req.body?.officeContact === "string" ? req.body.officeContact.trim() : "";
        if (value.length < 3 || value.length > 120) {
            return res.status(400).json({ message: "The office contact must be 3-120 characters." });
        }
        await setSetting("office_contact", value);
        return res.status(200).json({ message: "Office contact saved.", officeContact: value });
    } catch (error) {
        console.error("Update Office Contact Error:", error);
        return res.status(500).json({ message: "Server error saving the office contact." });
    }
};

// GET /api/admin/accounts?status=pending|declined  (oldest sign-up first)
exports.listAccounts = async (req, res) => {
    try {
        const status = req.query.status || "pending";
        if (!STATUSES.includes(status)) {
            return res.status(400).json({ message: "Status must be pending or declined." });
        }

        const { rows } = await db.query(
            `SELECT u."User_ID", u."First_Name", u."Last_Name", u."Email", u."Role",
                    u."Account_Status", u."Created_At", f."Faculty_Dept"
             FROM users u
             LEFT JOIN faculty f ON f."User_ID" = u."User_ID"
             WHERE u."Account_Status" = $1 AND u."Role" <> 'admin'
             ORDER BY u."Created_At" ASC`,
            [status]
        );

        return res.status(200).json({ accounts: rows });
    } catch (error) {
        console.error("List Accounts Error:", error);
        return res.status(500).json({ message: "Server error retrieving accounts." });
    }
};

// Shared by approve/decline: moves one account from an allowed status to a new one.
// The WHERE clause makes the change only if the account is still in an allowed
// status, so two admins acting at the same time cannot conflict.
async function changeStatus(req, res, { from, to, verb }) {
    try {
        const userId = parseId(req.params.userId);
        if (!userId) {
            return res.status(400).json({ message: "Invalid account." });
        }

        const result = await db.query(
            `UPDATE users SET "Account_Status" = $1
             WHERE "User_ID" = $2 AND "Role" <> 'admin' AND "Account_Status" = ANY($3::text[])
             RETURNING "First_Name", "Last_Name", "Email"`,
            [to, userId, from]
        );

        if (result.rowCount === 0) {
            return res.status(409).json({ message: `This account can't be ${verb} (it may already have been handled).` });
        }

        const u = result.rows[0];
        return res.status(200).json({ message: `${u.First_Name} ${u.Last_Name} (${u.Email}) was ${verb}.` });
    } catch (error) {
        console.error(`Account ${verb} Error:`, error);
        return res.status(500).json({ message: "Server error updating the account." });
    }
}

// PATCH /api/admin/accounts/:userId/approve  (pending or declined -> approved)
exports.approveAccount = (req, res) =>
    changeStatus(req, res, { from: ["pending", "declined"], to: "approved", verb: "approved" });

// PATCH /api/admin/accounts/:userId/decline  (pending -> declined)
exports.declineAccount = (req, res) =>
    changeStatus(req, res, { from: ["pending"], to: "declined", verb: "declined" });

// POST /api/admin/accounts/approve-all  (every pending account -> approved)
exports.approveAllPending = async (req, res) => {
    try {
        const result = await db.query(
            `UPDATE users SET "Account_Status" = 'approved'
             WHERE "Account_Status" = 'pending' AND "Role" <> 'admin'`
        );
        return res.status(200).json({
            message: `${result.rowCount} pending account${result.rowCount === 1 ? "" : "s"} approved.`,
            approved: result.rowCount,
        });
    } catch (error) {
        console.error("Approve All Pending Error:", error);
        return res.status(500).json({ message: "Server error approving accounts." });
    }
};

// -----------------------------------------------------------------------------
// Service hours requirement (migration 009)
// -----------------------------------------------------------------------------
// How many students each requirement applies to right now (shown with a warning
// before saving, because a change applies to everyone of that type at once)
async function requirementCounts() {
    const { rows } = await db.query(
        `SELECT COUNT(*) FILTER (WHERE "Transfer_Status" <> 'confirmed')::int AS standard,
                COUNT(*) FILTER (WHERE "Transfer_Status" = 'confirmed')::int AS transfer,
                COUNT(*) FILTER (WHERE "Transfer_Status" = 'pending')::int AS pending
         FROM student`
    );
    return rows[0];
}

// GET /api/admin/settings/required-hours
//   -> { standard, transfer, students: { standard, transfer, pending }, limits }
exports.getRequiredHoursSettings = async (req, res) => {
    try {
        return res.status(200).json({
            ...(await getRequiredHours()),
            students: await requirementCounts(),
            limits: { min: MIN_REQUIRED_HOURS, max: MAX_REQUIRED_HOURS },
        });
    } catch (error) {
        console.error("Get Required Hours Error:", error);
        return res.status(500).json({ message: "Server error retrieving the hours requirement." });
    }
};

// PUT /api/admin/settings/required-hours   Body: { standard?: number, transfer?: number }
// Applies to every student of that type immediately.
exports.updateRequiredHours = async (req, res) => {
    try {
        const changes = Object.entries(req.body || {}).filter(([key]) => ["standard", "transfer"].includes(key));
        if (changes.length === 0) {
            return res.status(400).json({ message: "Send standard and/or transfer hours." });
        }
        if (changes.some(([, value]) => !isValidRequiredHours(value))) {
            return res.status(400).json({
                message: `Required hours must be a number from ${MIN_REQUIRED_HOURS} to ${MAX_REQUIRED_HOURS}, in half-hour steps.`,
            });
        }
        for (const [key, value] of changes) {
            await setSetting(`required_hours_${key}`, value);
        }
        return res.status(200).json({
            message: "Hours requirement saved. It applies to all students of that type now.",
            ...(await getRequiredHours()),
            students: await requirementCounts(),
        });
    } catch (error) {
        console.error("Update Required Hours Error:", error);
        return res.status(500).json({ message: "Server error saving the hours requirement." });
    }
};

// PATCH /api/admin/students/:userId/transfer   Body: { status: "confirmed" | "none" }
// Confirm a student's transfer status, or set them back to standard (decline /
// remove). Only admins change it after sign-up.
exports.setTransferStatus = async (req, res) => {
    try {
        const userId = Number(req.params.userId);
        const { status } = req.body || {};
        if (!Number.isInteger(userId) || userId <= 0) {
            return res.status(400).json({ message: "Invalid student." });
        }
        if (!["confirmed", "none"].includes(status)) {
            return res.status(400).json({ message: 'Status must be "confirmed" or "none".' });
        }
        const { rows } = await db.query(
            `UPDATE student s SET "Transfer_Status" = $1
             FROM users u
             WHERE s."User_ID" = $2 AND u."User_ID" = s."User_ID"
             RETURNING u."First_Name", u."Last_Name"`,
            [status, userId]
        );
        if (rows.length === 0) {
            return res.status(404).json({ message: "Student not found." });
        }
        const name = `${rows[0].First_Name} ${rows[0].Last_Name}`;
        return res.status(200).json({
            message: status === "confirmed"
                ? `${name} is now a confirmed transfer student.`
                : `${name} now has the standard requirement.`,
            transferStatus: status,
        });
    } catch (error) {
        console.error("Set Transfer Status Error:", error);
        return res.status(500).json({ message: "Server error updating transfer status." });
    }
};

// -----------------------------------------------------------------------------
// Most students per opportunity (migration 010)
// -----------------------------------------------------------------------------
// Upcoming approved / pending opportunities whose capacity is above a number:
// they keep their capacity when the maximum is lowered (shown as a note)
async function eventsAbove(limit) {
    const { rows } = await db.query(
        `SELECT COUNT(*)::int AS n FROM opportunity
         WHERE "Capacity" > $1 AND "Approval_Status" IN ('Approved', 'Pending') AND "Date" >= CURRENT_DATE`,
        [limit]
    );
    return rows[0].n;
}

// GET /api/admin/settings/max-capacity -> { maxCapacity, ceiling }
exports.getMaxCapacitySetting = async (req, res) => {
    try {
        return res.status(200).json({ maxCapacity: await getMaxCapacity(), ceiling: MAX_CAPACITY_CEILING });
    } catch (error) {
        console.error("Get Max Capacity Error:", error);
        return res.status(500).json({ message: "Server error retrieving the student limit." });
    }
};

// PUT /api/admin/settings/max-capacity   Body: { maxCapacity: 1-500 }
// Applies to new and edited opportunities; existing ones keep their capacity.
exports.updateMaxCapacity = async (req, res) => {
    try {
        const { maxCapacity } = req.body || {};
        if (!isValidMaxCapacity(maxCapacity)) {
            return res.status(400).json({ message: `The limit must be a whole number from 1 to ${MAX_CAPACITY_CEILING}.` });
        }
        await setSetting("max_capacity", maxCapacity);
        const above = await eventsAbove(maxCapacity);
        return res.status(200).json({
            message: above
                ? `Saved. ${above} upcoming opportunit${above === 1 ? "y keeps its" : "ies keep their"} higher limit; new and edited ones use ${maxCapacity}.`
                : `Saved. Opportunities can now take up to ${maxCapacity} students.`,
            maxCapacity,
            eventsAbove: above,
        });
    } catch (error) {
        console.error("Update Max Capacity Error:", error);
        return res.status(500).json({ message: "Server error saving the student limit." });
    }
};

// -----------------------------------------------------------------------------
// Semester months for the statistics dashboard (migration 011)
// -----------------------------------------------------------------------------
// The terms as the admin page shows them: Spring January - May, ...
const describeTerms = (bounds) =>
    buildTerms(bounds).map((t) => ({ key: t.key, label: t.label, from: MONTHS[t.startMonth - 1], to: MONTHS[t.endMonth - 1] }));

// GET /api/admin/settings/semesters -> { springEndMonth, summerEndMonth, terms }
exports.getSemesterSettings = async (req, res) => {
    try {
        const bounds = await getSemesterBounds();
        return res.status(200).json({ ...bounds, terms: describeTerms(bounds) });
    } catch (error) {
        console.error("Get Semesters Error:", error);
        return res.status(500).json({ message: "Server error retrieving the semester dates." });
    }
};

// PUT /api/admin/settings/semesters   Body: { springEndMonth, summerEndMonth } (1-12)
// Spring always starts in January and Fall always ends in December; every
// term must have at least one month.
exports.updateSemesters = async (req, res) => {
    try {
        const { springEndMonth, summerEndMonth } = req.body || {};
        const bounds = { springEndMonth, summerEndMonth };
        if (!isValidBounds(bounds)) {
            return res.status(400).json({
                message: "Spring must end before Summer ends, and Summer must end by November, so every term has at least one month.",
            });
        }
        await setSetting("semester_bounds", `${springEndMonth},${summerEndMonth}`);
        return res.status(200).json({
            message: "Semester dates saved. The dashboard now groups opportunities by these months.",
            ...bounds,
            terms: describeTerms(bounds),
        });
    } catch (error) {
        console.error("Update Semesters Error:", error);
        return res.status(500).json({ message: "Server error saving the semester dates." });
    }
};
