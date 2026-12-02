const express = require("express");
const router = express.Router();

const auth = require("../middleware/authMiddleware");
const { isAdmin } = require("../middleware/roleMiddleware");
const adminController = require("../controllers/adminController");
const accountApproval = require("../controllers/accountApprovalController");
const statistics = require("../controllers/statisticsController");
const studentHours = require("../controllers/studentHoursController");
const dataBrowser = require("../controllers/dataBrowserController");
const gradTerm = require("../controllers/gradTermController");
const hourCredits = require("../controllers/hourCreditController");
const { passwordResetLimiter, hourCreditLimiter } = require("../middleware/rateLimiters");

// List admins
router.get("/admins", auth, isAdmin, adminController.getAdmins);

// Create admin (you must already be an admin to use this)
// The FIRST admin is created on the server with `npm run make-admin`.
router.post("/create-admin", auth, isAdmin, adminController.createAdmin);

// Remove an admin (refuses to remove the last admin)
router.delete("/admins/:userId", auth, isAdmin, adminController.removeAdmin);

// View all users
router.get("/users", auth, isAdmin, adminController.getAllUsers);

// Reset a student's or faculty member's password to a temporary one (A1)
router.post("/users/:userId/reset-password", auth, isAdmin, passwordResetLimiter, adminController.resetUserPassword);

// View all opportunities
router.get("/opportunities", auth, isAdmin, adminController.getAllOpportunities);

// View all communications (all opportunities)
router.get("/communications", auth, isAdmin, adminController.getAllCommunications);

// View all registrations (system log)
router.get("/registrations", auth, isAdmin, adminController.getAllRegistrations);

// View all attendance records (system log)
router.get("/attendance", auth, isAdmin, adminController.getAllAttendance);

// Promote/demote faculty to/from approver
router.patch("/faculty/:userId/approver", auth, isAdmin, adminController.setFacultyApproverStatus);

// Approve an opportunity
router.patch("/opportunity/:id/approve", auth, isAdmin, adminController.adminApproveOpportunity);

// Reject an opportunity
router.patch("/opportunity/:id/reject", auth, isAdmin, adminController.adminRejectOpportunity);

// Cancel any approved opportunity before it starts (reason shown to students)
router.patch("/opportunity/:id/cancel", auth, isAdmin, adminController.adminCancelOpportunity);

// Assign a (new) approver to an opportunity
router.patch("/opportunity/:id/assign-approver", auth, isAdmin, adminController.adminAssignApprover);

// Assign a (new) faculty member to an opportunity => useful if a faculty account is deleted or changed.
router.patch("/opportunity/:id/assign-faculty", auth, isAdmin, adminController.adminAssignFaculty);

// ----- Account approval (P5a) -----
// Approval switches per role (apply to new sign-ups)
router.get("/settings/approval", auth, isAdmin, accountApproval.getApprovalSettings);
router.put("/settings/approval", auth, isAdmin, accountApproval.updateApprovalSettings);

// Office contact shown in the approval messages
router.get("/settings/office-contact", auth, isAdmin, accountApproval.getOfficeContact);
router.put("/settings/office-contact", auth, isAdmin, accountApproval.updateOfficeContact);

// Service hours requirement (standard / transfer) and student transfer status
router.get("/settings/required-hours", auth, isAdmin, accountApproval.getRequiredHoursSettings);

// Statistics dashboard (aggregated participation; ?period=fall-2026 | all)
router.get("/statistics", auth, isAdmin, statistics.getStatistics);

// Student Hours: each student's completed hours (graduation clearance)
router.get("/students/hours", auth, isAdmin, studentHours.listStudentHours);
router.get("/students/:userId/hours", auth, isAdmin, studentHours.getStudentHours);

// Verified hours earned outside the portal, credited by the office (V1)
router.post("/students/:userId/hour-credits", auth, isAdmin, hourCreditLimiter, hourCredits.addCredit);
router.patch("/hour-credits/:creditId/remove", auth, isAdmin, hourCreditLimiter, hourCredits.removeCredit);

// Read-only data browser (whitelisted tables and columns; no editing)
router.get("/data", auth, isAdmin, dataBrowser.listTables);
router.get("/data/:table", auth, isAdmin, dataBrowser.getTableRows);
router.put("/settings/required-hours", auth, isAdmin, accountApproval.updateRequiredHours);
router.patch("/students/:userId/transfer", auth, isAdmin, accountApproval.setTransferStatus);

// Expected graduation term: admin correction, and the at-risk limit (G1)
router.put("/students/:userId/grad-term", auth, isAdmin, gradTerm.adminSetGradTerm);
router.get("/settings/at-risk", auth, isAdmin, gradTerm.getAtRiskSetting);
router.put("/settings/at-risk", auth, isAdmin, gradTerm.updateAtRiskSetting);

// Most students one opportunity can take (migration 010)
router.get("/settings/max-capacity", auth, isAdmin, accountApproval.getMaxCapacitySetting);
router.put("/settings/max-capacity", auth, isAdmin, accountApproval.updateMaxCapacity);

// Semester months used by the statistics dashboard (migration 011)
router.get("/settings/semesters", auth, isAdmin, accountApproval.getSemesterSettings);
router.put("/settings/semesters", auth, isAdmin, accountApproval.updateSemesters);

// Pending / declined accounts and decisions
router.get("/accounts", auth, isAdmin, accountApproval.listAccounts);
router.post("/accounts/approve-all", auth, isAdmin, accountApproval.approveAllPending);
router.patch("/accounts/:userId/approve", auth, isAdmin, accountApproval.approveAccount);
router.patch("/accounts/:userId/decline", auth, isAdmin, accountApproval.declineAccount);

module.exports = router;

