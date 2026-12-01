// =============================================================================
// Opportunity routes - mounted at /api/opportunity in server.js
// -----------------------------------------------------------------------------
// Every route runs, in order:
//   auth         -> checks the login token and loads the user + CURRENT role
//                   from the database (middleware/authMiddleware.js)
//   role check   -> isStudent / isFacultyOrApprover / isApprover / isRegularFaculty
//                   (middleware/roleMiddleware.js); anyone else gets 403
//   controller   -> the handler in controllers/opportunityController.js
//
// Routes with an :id always end in a fixed word (e.g. /:id/registrations), so
// they never clash with one-word routes such as /pending or /my-submissions.
// =============================================================================

const express = require("express");
const router = express.Router();

const auth = require("../middleware/authMiddleware");
const { isFacultyOrApprover, isApprover, isRegularFaculty, isStudent } = require("../middleware/roleMiddleware");

const opportunityController = require("../controllers/opportunityController");
// Per-user limits on actions that write data (middleware/rateLimiters.js)
const { opportunityWriteLimiter, registrationLimiter } = require("../middleware/rateLimiters");

// Faculty creates an opportunity (saved as "Pending" until an approver decides).
// isRegularFaculty: faculty only, and NOT approvers (approvers review, they don't create).
router.post("/create", auth, isRegularFaculty, opportunityWriteLimiter, opportunityController.createOpportunity);

// Limits for the Create / Edit form (e.g. the most students an event can take)
router.get("/limits", auth, isFacultyOrApprover, opportunityController.getFormLimits);

// Faculty manage their OWN opportunities (approvers too, for ones they created):
// edit a Pending one / edit + resubmit a Rejected one (F1, F2)
router.put("/:id", auth, isFacultyOrApprover, opportunityWriteLimiter, opportunityController.updateOpportunity);
// withdraw (delete) a Pending or Rejected one (F1)
router.delete("/:id", auth, isFacultyOrApprover, opportunityController.withdrawOpportunity);
// cancel an Approved one before it starts, with a reason for students (F1)
router.patch("/:id/cancel", auth, isFacultyOrApprover, opportunityController.cancelOpportunity);

// Approver approves an opportunity
router.patch("/approve/:id", auth, isApprover, opportunityController.approveOpportunity);

// Approver (or admin) takes back their own approval while nobody has registered
router.patch("/:id/undo-approval", auth, isApprover, opportunityController.undoApproval);

// Students view approved opportunities
router.get("/approved", auth, isStudent, opportunityController.listApproved);

// Approver views opportunities THEY approved
router.get("/approved-by-me", auth, isApprover, opportunityController.listApprovedByApprover);

// Approver views opportunities THEY rejected
router.get("/rejected-by-me", auth, isApprover, opportunityController.listRejectedByMe);

// Approvers view pending opportunities
router.get("/pending", auth, isApprover, opportunityController.listPending);

// Faculty views their submitted opportunities
router.get("/my-submissions", auth, isFacultyOrApprover, opportunityController.listMySubmissions);

// Student registers for an opportunity
router.post("/register/:id", auth, isStudent, registrationLimiter, opportunityController.registerForOpportunity);

// Student unregisters for an opportunity
router.delete("/unregister/:id", auth, isStudent, registrationLimiter, opportunityController.unregisterFromOpportunity);

// Faculty retrieves all registered students for an opportunity
router.get("/:id/registrations", auth, isFacultyOrApprover, opportunityController.getRegistrations);

// Faculty submits attendance
router.post("/:id/attendance", auth, isFacultyOrApprover, opportunityController.submitAttendance);

// Student views their registrations
router.get("/my-registrations", auth, isStudent, opportunityController.listMyRegistrations);


module.exports = router;
