// =============================================================================
// Role checks (authorization) - run AFTER authMiddleware on protected routes
// -----------------------------------------------------------------------------
// Usage: router.post(path, auth, isStudent, handler)
//
// SECURITY: logging in proves WHO the user is; these checks decide WHAT they may
//   do. Each route lists the role it needs, and anyone else gets 403 Forbidden.
//   req.user.role is read from the DATABASE by authMiddleware on every request
//   (utils/roles.js effectiveRole): student | faculty | approver | admin, where
//   "approver" is a faculty member whose Approver flag is on. So "faculty" here
//   always means a faculty member who is NOT an approver.
// REUSABILITY: one small factory builds every check, so each one is a single,
//   readable line: which roles may pass, and the message for everyone else.
// =============================================================================

// Allows only the listed roles; everyone else gets 403 with the given message
const allow = (roles, message) => (req, res, next) => {
    if (!roles.includes(req.user.role)) {
        return res.status(403).json({ message });
    }
    next();
};

// STUDENT ONLY
exports.isStudent = allow(["student"], "Access denied. Students only.");

// ADMIN ONLY
exports.isAdmin = allow(["admin"], "Access denied. Admin only.");

// APPROVER (or admin, who supervises everything) - reviewing opportunities
exports.isApprover = allow(["approver", "admin"], "Access denied. Approver privilege required.");

// FACULTY OR APPROVER - "manage my own opportunities" routes (my submissions,
// registrations, attendance, announcements). A faculty member promoted to
// approver keeps managing the opportunities they created. Safe because each of
// those handlers also checks the user OWNS the opportunity (Faculty_ID = userId).
exports.isFacultyOrApprover = allow(["faculty", "approver"], "Access denied. Faculty only.");

// FACULTY WHO ARE NOT APPROVERS - creating opportunities (POST /opportunity/create),
// so nobody can approve their own submission. Approvers and admins are refused.
exports.isRegularFaculty = (req, res, next) => {
    if (req.user.role === "faculty") return next();
    const message =
        req.user.role === "approver" ? "Approvers cannot create opportunities."
        : req.user.role === "admin" ? "Admins cannot perform this action."
        : "Access denied. Faculty only.";
    return res.status(403).json({ message });
};
