// =============================================================================
// Data browser (admins only) - READ-ONLY view of the database tables
// -----------------------------------------------------------------------------
//   GET /api/admin/data                 the tables, with descriptions and row counts
//   GET /api/admin/data/:table          one page of rows
//        ?page=1&search=text&sort=column&dir=asc|desc&export=1
//
// SECURITY
// - Only the tables and columns listed in TABLES can be read. Every table and
//   column name in the SQL comes from this list, never from the request, so a
//   crafted request cannot reach anything else; search text is a parameter.
// - users."Password_Hash" is never listed, so it is never shown or exported.
// - There is no way to change data here: every change goes through the app's
//   own pages so its rules (e.g. recalculated hour totals) stay intact. The
//   Supabase dashboard remains for full database administration.
// =============================================================================

const db = require("../config/db");

const PAGE_SIZE = 50;
const EXPORT_LIMIT = 5000;

const name = (alias) => `${alias}."First_Name" || ' ' || ${alias}."Last_Name"`;

// column: { key, label, sql, type } - type: text | number | bool | date | datetime | time
const TABLES = [
    {
        key: "users",
        label: "Users",
        description: "Every account: students, faculty and admins (password hashes are never shown).",
        from: `users u`,
        defaultSort: "User_ID",
        columns: [
            { key: "User_ID", label: "User ID", sql: `u."User_ID"`, type: "number" },
            { key: "First_Name", label: "First name", sql: `u."First_Name"` },
            { key: "Last_Name", label: "Last name", sql: `u."Last_Name"` },
            { key: "Email", label: "Email", sql: `u."Email"` },
            { key: "Role", label: "Role", sql: `u."Role"` },
            { key: "Account_Status", label: "Account status", sql: `u."Account_Status"` },
            { key: "Created_At", label: "Created", sql: `u."Created_At"`, type: "datetime" },
            { key: "Password_Changed_At", label: "Password changed", sql: `u."Password_Changed_At"`, type: "datetime" },
            { key: "Must_Change_Password", label: "Temporary password", sql: `u."Must_Change_Password"`, type: "bool" },
        ],
    },
    {
        key: "student",
        label: "Students",
        description: "Student details: total verified hours, transfer status and expected graduation term.",
        from: `student s JOIN users u ON u."User_ID" = s."User_ID"`,
        defaultSort: "User_ID",
        columns: [
            { key: "User_ID", label: "User ID", sql: `s."User_ID"`, type: "number" },
            { key: "Name", label: "Name", sql: name("u") },
            { key: "Email", label: "Email", sql: `u."Email"` },
            { key: "Service_Hours_Total", label: "Hours total", sql: `s."Service_Hours_Total"`, type: "number" },
            { key: "Transfer_Status", label: "Transfer status", sql: `s."Transfer_Status"` },
            { key: "Grad_Season", label: "Graduation season", sql: `s."Grad_Season"` },
            { key: "Grad_Year", label: "Graduation year", sql: `s."Grad_Year"`, type: "number" },
        ],
    },
    {
        key: "faculty",
        label: "Faculty",
        description: "Faculty details: department and whether they are an approver.",
        from: `faculty f JOIN users u ON u."User_ID" = f."User_ID"`,
        defaultSort: "User_ID",
        columns: [
            { key: "User_ID", label: "User ID", sql: `f."User_ID"`, type: "number" },
            { key: "Name", label: "Name", sql: name("u") },
            { key: "Email", label: "Email", sql: `u."Email"` },
            { key: "Faculty_Dept", label: "Department", sql: `f."Faculty_Dept"` },
            { key: "Approver", label: "Approver", sql: `f."Approver"`, type: "bool" },
        ],
    },
    {
        key: "opportunity",
        label: "Opportunities",
        description: "Every opportunity, whatever its status.",
        from: `opportunity o`,
        defaultSort: "Opportunity_ID",
        columns: [
            { key: "Opportunity_ID", label: "ID", sql: `o."Opportunity_ID"`, type: "number" },
            { key: "Title", label: "Title", sql: `o."Title"` },
            { key: "Type", label: "Type", sql: `o."Type"` },
            { key: "Date", label: "Date", sql: `o."Date"`, type: "date" },
            { key: "Start_Time", label: "Start", sql: `o."Start_Time"`, type: "time" },
            { key: "End_Time", label: "End", sql: `o."End_Time"`, type: "time" },
            { key: "Duration", label: "Hours", sql: `o."Duration"`, type: "number" },
            { key: "Location", label: "Location", sql: `o."Location"` },
            { key: "Person_In_Charge", label: "Person in charge", sql: `o."Person_In_Charge"` },
            { key: "Capacity", label: "Capacity", sql: `o."Capacity"`, type: "number" },
            { key: "Approval_Status", label: "Status", sql: `o."Approval_Status"` },
            { key: "Rejection_Reason", label: "Rejection reason", sql: `o."Rejection_Reason"` },
            { key: "Cancellation_Reason", label: "Cancellation reason", sql: `o."Cancellation_Reason"` },
            { key: "Description", label: "Description", sql: `o."Description"` },
            { key: "Faculty_ID", label: "Faculty ID", sql: `o."Faculty_ID"`, type: "number" },
            { key: "Approver_ID", label: "Approver ID", sql: `o."Approver_ID"`, type: "number" },
        ],
    },
    {
        key: "registration",
        label: "Registrations",
        description: "Which student signed up for which opportunity.",
        from: `registration r JOIN users u ON u."User_ID" = r."Student_ID" JOIN opportunity o ON o."Opportunity_ID" = r."Opportunity_ID"`,
        defaultSort: "Registration_ID",
        columns: [
            { key: "Registration_ID", label: "ID", sql: `r."Registration_ID"`, type: "number" },
            { key: "Student", label: "Student", sql: name("u") },
            { key: "Student_ID", label: "Student ID", sql: `r."Student_ID"`, type: "number" },
            { key: "Opportunity", label: "Opportunity", sql: `o."Title"` },
            { key: "Opportunity_ID", label: "Opportunity ID", sql: `r."Opportunity_ID"`, type: "number" },
            { key: "Registration_Date", label: "Registered", sql: `r."Registration_Date"`, type: "datetime" },
        ],
    },
    {
        key: "attendance",
        label: "Attendance",
        description: "Attendance recorded by faculty, with the hours each student earned.",
        from: `attendance a JOIN users u ON u."User_ID" = a."Student_ID" JOIN opportunity o ON o."Opportunity_ID" = a."Opportunity_ID"`,
        defaultSort: "Attendance_ID",
        columns: [
            { key: "Attendance_ID", label: "ID", sql: `a."Attendance_ID"`, type: "number" },
            { key: "Student", label: "Student", sql: name("u") },
            { key: "Opportunity", label: "Opportunity", sql: `o."Title"` },
            { key: "Date", label: "Date", sql: `o."Date"`, type: "date" },
            { key: "Attended", label: "Attended", sql: `a."Attended"`, type: "bool" },
            { key: "Hours_Earned", label: "Hours earned", sql: `a."Hours_Earned"`, type: "number" },
        ],
    },
    {
        key: "communication",
        label: "Announcements",
        description: "Announcements faculty posted for their opportunities.",
        from: `communication c JOIN users u ON u."User_ID" = c."Faculty_ID" JOIN opportunity o ON o."Opportunity_ID" = c."Opportunity_ID"`,
        defaultSort: "Communication_ID",
        columns: [
            { key: "Communication_ID", label: "ID", sql: `c."Communication_ID"`, type: "number" },
            { key: "Opportunity", label: "Opportunity", sql: `o."Title"` },
            { key: "Faculty", label: "Posted by", sql: name("u") },
            { key: "Message_Content", label: "Message", sql: `c."Message_Content"` },
            { key: "Timestamp", label: "Posted", sql: `c."Timestamp"`, type: "datetime" },
        ],
    },
    {
        key: "grad_term_history",
        label: "Graduation changes",
        description: "Every change of a student's expected graduation term: old, new, who changed it and when.",
        from: `grad_term_history h JOIN users u ON u."User_ID" = h."Student_ID" LEFT JOIN users c ON c."User_ID" = h."Changed_By"`,
        defaultSort: "History_ID",
        columns: [
            { key: "History_ID", label: "ID", sql: `h."History_ID"`, type: "number" },
            { key: "Student", label: "Student", sql: name("u") },
            { key: "Old_Term", label: "From", sql: `h."Old_Season" || ' ' || h."Old_Year"` },
            { key: "New_Term", label: "To", sql: `h."New_Season" || ' ' || h."New_Year"` },
            { key: "Changed_By", label: "Changed by", sql: name("c") },
            { key: "Changed_At", label: "Changed", sql: `h."Changed_At"`, type: "datetime" },
        ],
    },
    {
        key: "hour_credit",
        label: "Credited hours",
        description: "Hours earned outside the portal that the office credited, including removed ones and why.",
        from: `hour_credit k JOIN users u ON u."User_ID" = k."Student_ID" LEFT JOIN users a ON a."User_ID" = k."Added_By" LEFT JOIN users r ON r."User_ID" = k."Removed_By"`,
        defaultSort: "Credit_ID",
        columns: [
            { key: "Credit_ID", label: "ID", sql: `k."Credit_ID"`, type: "number" },
            { key: "Student", label: "Student", sql: name("u") },
            { key: "Hours", label: "Hours", sql: `k."Hours"`, type: "number" },
            { key: "Earned_On", label: "Earned on", sql: `k."Earned_On"`, type: "date" },
            { key: "Note", label: "Note", sql: `k."Note"` },
            { key: "Added_By", label: "Added by", sql: name("a") },
            { key: "Added_At", label: "Added", sql: `k."Added_At"`, type: "datetime" },
            { key: "Removed_By", label: "Removed by", sql: name("r") },
            { key: "Removed_At", label: "Removed", sql: `k."Removed_At"`, type: "datetime" },
            { key: "Removal_Reason", label: "Removal reason", sql: `k."Removal_Reason"` },
        ],
    },
    {
        key: "app_settings",
        label: "Settings",
        description: "Admin settings (approval switches, office contact, requirements, limits, semesters, at-risk limit).",
        from: `app_settings s`,
        defaultSort: "Key",
        columns: [
            { key: "Key", label: "Setting", sql: `s."Key"` },
            { key: "Value", label: "Value", sql: `s."Value"` },
            { key: "Updated_At", label: "Updated", sql: `s."Updated_At"`, type: "datetime" },
        ],
    },
    {
        key: "schema_migrations",
        label: "Migrations",
        description: "Database changes that have been applied, in order.",
        from: `schema_migrations m`,
        defaultSort: "Name",
        columns: [
            { key: "Name", label: "Migration", sql: `m."Name"` },
            { key: "Applied_At", label: "Applied", sql: `m."Applied_At"`, type: "datetime" },
        ],
    },
    {
        key: "keep_alive",
        label: "Keep-alive",
        description: "The daily heartbeat that stops the free database from pausing.",
        from: `keep_alive k`,
        defaultSort: "ID",
        columns: [
            { key: "ID", label: "ID", sql: `k."ID"`, type: "number" },
            { key: "Last_Ping", label: "Last ping", sql: `k."Last_Ping"`, type: "datetime" },
            { key: "Ping_Count", label: "Pings", sql: `k."Ping_Count"`, type: "number" },
        ],
    },
];

const BY_KEY = Object.fromEntries(TABLES.map((t) => [t.key, t]));
const publicColumns = (t) => t.columns.map(({ key, label, type = "text" }) => ({ key, label, type }));

// GET /api/admin/data
exports.listTables = async (req, res) => {
    try {
        const counts = await Promise.all(
            TABLES.map((t) => db.query(`SELECT COUNT(*)::int AS n FROM ${t.from}`).then((r) => r.rows[0].n))
        );
        return res.status(200).json({
            tables: TABLES.map((t, i) => ({ key: t.key, label: t.label, description: t.description, rows: counts[i] })),
        });
    } catch (error) {
        console.error("Data Browser Tables Error:", error);
        return res.status(500).json({ message: "Server error listing the tables." });
    }
};

// GET /api/admin/data/:table
exports.getTableRows = async (req, res) => {
    try {
        const table = BY_KEY[req.params.table];
        if (!table) {
            return res.status(404).json({ message: "Unknown table." });
        }

        const exporting = req.query.export === "1";
        const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
        const search = typeof req.query.search === "string" ? req.query.search.trim().slice(0, 100) : "";
        // Sort column and direction come from the whitelist only
        const sortColumn = table.columns.find((c) => c.key === req.query.sort) || table.columns.find((c) => c.key === table.defaultSort);
        const dir = req.query.dir === "desc" ? "DESC" : "ASC";

        const params = [];
        let where = "TRUE";
        if (search) {
            params.push(`%${search.replace(/[\\%_]/g, (m) => `\\${m}`)}%`);
            where = "(" + table.columns.map((c) => `CAST(${c.sql} AS text) ILIKE $1`).join(" OR ") + ")";
        }

        const select = table.columns.map((c) => `${c.sql} AS "${c.key}"`).join(", ");
        const limit = exporting ? EXPORT_LIMIT : PAGE_SIZE;
        const offset = exporting ? 0 : (page - 1) * PAGE_SIZE;

        const [{ rows }, { rows: count }] = await Promise.all([
            db.query(
                `SELECT ${select} FROM ${table.from} WHERE ${where}
                 ORDER BY ${sortColumn.sql} ${dir} NULLS LAST
                 LIMIT ${limit} OFFSET ${offset}`,
                params
            ),
            db.query(`SELECT COUNT(*)::int AS n FROM ${table.from} WHERE ${where}`, params),
        ]);

        return res.status(200).json({
            table: { key: table.key, label: table.label, description: table.description },
            columns: publicColumns(table),
            rows,
            total: count[0].n,
            page: exporting ? 1 : page,
            pageSize: limit,
            sort: sortColumn.key,
            dir: dir.toLowerCase(),
        });
    } catch (error) {
        console.error("Data Browser Rows Error:", error);
        return res.status(500).json({ message: "Server error reading the table." });
    }
};

exports.TABLES = TABLES;
