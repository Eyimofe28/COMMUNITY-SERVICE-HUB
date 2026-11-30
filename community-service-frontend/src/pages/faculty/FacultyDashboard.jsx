// =============================================================================
// Faculty dashboard - the faculty member's own submitted opportunities
// -----------------------------------------------------------------------------
// Route: /faculty/dashboard (faculty role only). Newly created opportunities
// land here under "Pending" (see FacultyCreateOpportunity.jsx).
//
// Loads GET /api/opportunity/my-submissions, splits the results into
// Pending / Approved / Rejected / Cancelled tabs, and shows ITEMS_PER_PAGE cards
// per page. Clicking a card expands its details and actions (faculty batch):
//   Pending   -> Edit, Withdraw            Rejected -> Edit & Resubmit, Withdraw
//   Approved  -> Cancel (before it starts, with a reason students will see)
// =============================================================================

import { useEffect, useState } from "react";
import api, { getErrorMessage } from "../../api/axios";

import {
  Box,
  Paper,
  Typography,
  Avatar,
  Stack,
  Divider,
  CircularProgress,
  Chip,
  Tabs,
  Tab,
  Button,
  Alert,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogContentText,
  DialogActions,
  TextField,
} from "@mui/material";

import AppLayout from "../../components/app/AppLayout";
import { PANEL, HEADER, SEARCH_WIDTH, BANNER, BANNER_ART, SCROLL_AREA, SCROLLABLE_TABS } from "../../components/app/pageStyles";
import { getSession } from "../../utils/auth";
import greetingsImg from "./greetings.png";
import { formatDate, formatTimeRange, formatHours, hasStarted, isExpiredPending } from "../../utils/dates";
import SearchField from "../../components/SearchField";
import LoadError from "../../components/LoadError";
import { useFeedback } from "../../components/Feedback";
import { ApproverRoleNote, ApproverNothingYet, isApproverSession } from "../../components/ApproverRole";
import { matchesSearch, OPPORTUNITY_SEARCH_FIELDS } from "../../utils/search";
import OpportunityTypeIcon from "../../components/OpportunityTypeIcon";
import { typeLabel } from "../../utils/opportunityTypes";

// =========================================================
//                   MAIN COMPONENT
// =========================================================
export default function FacultyDashboard() {
  // Saved at login (utils/auth.js); the token is only used to decide whether to load
  const token = localStorage.getItem("token");
  const firstName = localStorage.getItem("firstName") || "Faculty";

  // Submissions split by Approval_Status (one array per tab)
  const [pending, setPending] = useState([]);
  const [approved, setApproved] = useState([]);
  const [rejected, setRejected] = useState([]);
  const [cancelled, setCancelled] = useState([]);

  // Withdraw / cancel confirmation: { opp, type: "withdraw" | "cancel" } or null
  const [action, setAction] = useState(null);
  // Reason typed in the cancel dialog (shown to registered students)
  const [cancelReason, setCancelReason] = useState("");
  const [acting, setActing] = useState(false);
  // Action results are shown as toasts; a failed load is shown in the list area
  const feedback = useFeedback();
  const [loadError, setLoadError] = useState("");

  const [loading, setLoading] = useState(true);
  // Selected tab: 0 = Pending, 1 = Approved, 2 = Rejected, 3 = Cancelled
  const [tab, setTab] = useState(0);
  // Opportunity_ID of the card that is expanded (null = none)
  const [expandedId, setExpandedId] = useState(null);
  // Current page number (starting at 0) kept separately for each tab
  const [pendingPage, setPendingPage] = useState(0);
  const [approvedPage, setApprovedPage] = useState(0);
  const [rejectedPage, setRejectedPage] = useState(0);
  const [cancelledPage, setCancelledPage] = useState(0);
  // Text in the header search box (L1); filters the current tab's list
  const [search, setSearch] = useState("");

  // Cards shown per page in each tab (the list scrolls inside its box if the
  // window is too short for all four)
  const ITEMS_PER_PAGE = 4;

  // ---------------- LOAD SUBMISSIONS ----------------
  // Fetches this faculty member's opportunities (newest first) and sorts them
  // into the four tabs. Runs when the page opens and again after an action.
  const fetchSubmissions = async () => {
    setLoading(true);
    setLoadError("");
    try {
      const res = await api.get("/opportunity/my-submissions");

      const rows = res.data.submissions || [];

      // Group them client-side
      setPending(rows.filter((o) => o.Approval_Status === "Pending"));
      setApproved(rows.filter((o) => o.Approval_Status === "Approved"));
      setRejected(rows.filter((o) => o.Approval_Status === "Rejected"));
      setCancelled(rows.filter((o) => o.Approval_Status === "Cancelled"));
    } catch (err) {
      setLoadError(getErrorMessage(err, "Failed to load your opportunities."));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (token) fetchSubmissions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  // ---------------- WITHDRAW / CANCEL ----------------
  // Runs the confirmed action, shows the result and reloads the lists
  const confirmAction = async () => {
    const { opp, type } = action;
    setActing(true);
    try {
      const res =
        type === "withdraw"
          ? await api.delete(`/opportunity/${opp.Opportunity_ID}`)
          : await api.patch(`/opportunity/${opp.Opportunity_ID}/cancel`, { reason: cancelReason });
      feedback.success(res.data.message);
      setExpandedId(null);
      await fetchSubmissions();
    } catch (err) {
      feedback.error(getErrorMessage(err, `Failed to ${type} the opportunity.`));
    } finally {
      setActing(false);
      setAction(null);
      setCancelReason("");
    }
  };

  // Opens the edit page (Pending = edit, Rejected = edit & resubmit)
  const openEditor = (opp) => {
    window.location.href = `${process.env.PUBLIC_URL}/faculty/edit/${opp.Opportunity_ID}`;
  };

  // Switching tabs collapses any expanded card
  const handleTabChange = (e, v) => {
    setTab(v);
    setExpandedId(null);
  };

  // Get current page based on tab
  const getCurrentPage = () => {
    if (tab === 0) return pendingPage;
    if (tab === 1) return approvedPage;
    if (tab === 2) return rejectedPage;
    return cancelledPage;
  };

  // Set current page based on tab
  const setCurrentPage = (page) => {
    if (tab === 0) setPendingPage(page);
    else if (tab === 1) setApprovedPage(page);
    else if (tab === 2) setRejectedPage(page);
    else setCancelledPage(page);
  };

  // Get current tab data
  const getCurrentData = () => {
    if (tab === 0) return pending;
    if (tab === 1) return approved;
    if (tab === 2) return rejected;
    return cancelled;
  };

  // A new search starts every tab again from its first page
  const handleSearchChange = (value) => {
    setSearch(value);
    setPendingPage(0);
    setApprovedPage(0);
    setRejectedPage(0);
    setCancelledPage(0);
  };

  // Paginate data: the slice of the current tab's (searched) list for the current page
  const tabData = getCurrentData();
  const currentData = tabData.filter((opp) => matchesSearch(opp, search, OPPORTUNITY_SEARCH_FIELDS));
  const totalPages = Math.ceil(currentData.length / ITEMS_PER_PAGE);
  // L6: never past the last page (e.g. after withdrawing the only card on the
  // last page, the previous page is shown instead of an empty one)
  const currentPage = Math.min(getCurrentPage(), Math.max(totalPages - 1, 0));
  const startIdx = currentPage * ITEMS_PER_PAGE;
  const paginatedData = currentData.slice(startIdx, startIdx + ITEMS_PER_PAGE);

  // Next / Previous page buttons (stop at the first and last page)
  const handleNextPage = () => {
    if (currentPage < totalPages - 1) {
      setCurrentPage(currentPage + 1);
    }
  };

  const handlePrevPage = () => {
    if (currentPage > 0) {
      setCurrentPage(currentPage - 1);
    }
  };

  // ---------- STATUS CHIP COLORS ----------
  // Props for the status badge: green = Approved, red = Rejected, grey = Cancelled, yellow = Pending
  const getStatusChipProps = (status) => {
    const base = {
      label: status,
      sx: { fontWeight: 600, textTransform: "none" },
      size: "small",
    };

    if (status === "Approved") {
      return { ...base, sx: { ...base.sx, bgcolor: "#DCFCE7", color: "#166534" } };
    }
    if (status === "Rejected") {
      return { ...base, sx: { ...base.sx, bgcolor: "#FEE2E2", color: "#B91C1C" } };
    }
    if (status === "Cancelled") {
      return { ...base, sx: { ...base.sx, bgcolor: "#E5E7EB", color: "#374151" } };
    }
    return { ...base, sx: { ...base.sx, bgcolor: "#FEF9C3", color: "#92400E" } };
  };

  // ---------- REUSABLE OPPORTUNITY CARD ----------
  // Renders one opportunity; clicking it toggles the expanded details.
  // Date and time are formatted for display ("Wed, Oct 21, 2026", "9:00 AM – 11:30 AM").
  const OpportunityCard = (opp) => {
    const id = opp.Opportunity_ID;
    const expanded = expandedId === id;

    const date = opp.Date ? formatDate(opp.Date) : "";
    const timeRange = opp.Start_Time && opp.End_Time ? formatTimeRange(opp.Start_Time, opp.End_Time) : "";

    return (
      <Paper
        key={id}
        elevation={0}
        sx={{
          borderRadius: "22px",
          bgcolor: "#FFFFFF",
          mb: 2,
          p: { xs: 2, sm: 2.5 },
          boxShadow: "0 10px 30px rgba(15, 68, 52, 0.06)",
          cursor: "pointer",
          "&:hover": {
            boxShadow: "0 16px 38px rgba(15, 68, 52, 0.12)",
            transform: "translateY(-2px)",
          },
          transition: "all 0.2s ease",
        }}
        onClick={() => setExpandedId(expanded ? null : id)}
      >
        {/* ---- Top Row with Fixed Layout ----
            Phones: title and status on the first line, date and time under them */}
        <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr auto", sm: "1fr 200px 120px" }, columnGap: 2, rowGap: 1, alignItems: "center" }}>
          <Box sx={{ display: "flex", gap: 2, alignItems: "center", minWidth: 0 }}>
            <Box
              sx={{
                width: 48,
                height: 48,
                borderRadius: "18px",
                bgcolor: "#E5F6ED",
                display: "flex",
                justifyContent: "center",
                alignItems: "center",
                flexShrink: 0,
              }}
            >
              <OpportunityTypeIcon type={opp.Type} />
            </Box>

            <Box sx={{ minWidth: 0 }}>
              <Typography
                sx={{ fontWeight: 700, color: "#111827", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
              >
                {opp.Title}
              </Typography>
              <Typography variant="body2" sx={{ color: "#6B7280" }}>
                {typeLabel(opp.Type)}
              </Typography>
            </Box>
          </Box>

          <Box sx={{ textAlign: { xs: "left", sm: "right" }, gridColumn: { xs: "1 / -1", sm: "auto" }, gridRow: { xs: 2, sm: "auto" }, pl: { xs: "64px", sm: 0 } }}>
            {opp.Duration && (
              <Typography variant="body2" sx={{ fontWeight: 600 }}>
                {formatHours(opp.Duration)}
              </Typography>
            )}
            <Typography variant="body2" sx={{ color: "#6B7280" }}>
              {date}
            </Typography>
            <Typography variant="body2" sx={{ color: "#6B7280" }}>
              {timeRange}
            </Typography>
          </Box>

          <Box sx={{ display: "flex", justifyContent: "flex-end", gridColumn: { xs: 2, sm: "auto" }, gridRow: { xs: 1, sm: "auto" } }}>
            {isExpiredPending(opp) ? (
              // Pending but its start time passed: nobody reviewed it in time
              <Chip size="small" label="Expired" sx={{ fontWeight: 600, bgcolor: "#ed5421", color: "#f5f0ec" }} />
            ) : (
              <Chip {...getStatusChipProps(opp.Approval_Status)} />
            )}
          </Box>
        </Box>

        {/* ---- Expanded Details ---- */}
        {expanded && (
          <>
            <Divider sx={{ my: 2 }} />
            <Stack spacing={0.5}>
              <Typography sx={{ color: "#4B5563" }}>{opp.Description}</Typography>

              {opp.Location && (
                <Typography variant="body2" sx={{ color: "#6B7280" }}>
                  Location: {opp.Location}
                </Typography>
              )}

              {/* Registrations vs capacity (approved / cancelled) */}
              {["Approved", "Cancelled"].includes(opp.Approval_Status) && (
                <Typography variant="body2" sx={{ color: "#6B7280" }}>
                  Registered: {opp.Registered_Count ?? 0}
                  {opp.Capacity ? ` / ${opp.Capacity} spots` : " (no limit)"}
                </Typography>
              )}
              {opp.Approval_Status === "Pending" && opp.Capacity && (
                <Typography variant="body2" sx={{ color: "#6B7280" }}>
                  Max students: {opp.Capacity}
                </Typography>
              )}

              {/* Expired: explain, and point to the two ways out */}
              {isExpiredPending(opp) && (
                <Alert severity="warning" sx={{ mt: 1, borderRadius: "12px" }}>
                  This opportunity wasn't reviewed before its start time, so it can no longer be approved and has
                  left the approvers' queue. Edit it with a new date to send it back for review, or withdraw it.
                </Alert>
              )}

              {/* Rejection reason (only on rejected opportunities) */}
              {opp.Approval_Status === "Rejected" && opp.Rejection_Reason && (
                <Typography variant="body2" sx={{ color: "#B91C1C", mt: 1 }}>
                  <strong>Rejection Reason:</strong> {opp.Rejection_Reason}
                </Typography>
              )}

              {/* Cancellation reason (only on cancelled opportunities) */}
              {opp.Approval_Status === "Cancelled" && opp.Cancellation_Reason && (
                <Typography variant="body2" sx={{ color: "#374151", mt: 1 }}>
                  <strong>{opp.Cancelled_By_Office ? "Cancelled by the Community Service office:" : "Cancelled:"}</strong>{" "}
                  {opp.Cancellation_Reason}
                </Typography>
              )}
            </Stack>

            {/* ---- Actions (buttons stop the click from collapsing the card) ---- */}
            <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap" sx={{ mt: 2 }} onClick={(e) => e.stopPropagation()}>
              {opp.Approval_Status === "Pending" && (
                <Button size="small" variant="contained" sx={{ bgcolor: "#0B3D2E", textTransform: "none" }} onClick={() => openEditor(opp)}>
                  {isExpiredPending(opp) ? "Reschedule" : "Edit"}
                </Button>
              )}
              {opp.Approval_Status === "Rejected" && (
                <Button size="small" variant="contained" sx={{ bgcolor: "#0B3D2E", textTransform: "none" }} onClick={() => openEditor(opp)}>
                  Edit & Resubmit
                </Button>
              )}
              {["Pending", "Rejected"].includes(opp.Approval_Status) && (
                <Button size="small" variant="outlined" color="error" sx={{ textTransform: "none" }} onClick={() => setAction({ opp, type: "withdraw" })}>
                  Withdraw
                </Button>
              )}
              {opp.Approval_Status === "Approved" && !hasStarted(opp.Date, opp.Start_Time) && (
                <Button size="small" variant="outlined" color="error" sx={{ textTransform: "none" }} onClick={() => setAction({ opp, type: "cancel" })}>
                  Cancel Opportunity
                </Button>
              )}
            </Stack>
          </>
        )}
      </Paper>
    );
  };

  // =========================================================
  //                      RENDER UI
  // =========================================================
  return (
    
    <AppLayout active="dashboard">

      <Box sx={{ ...PANEL, p: { xs: 2, sm: 3, md: 4 } }}>
        {/* ----- Top Bar (same spacing as the student pages) ----- */}
        <Box sx={HEADER}>
          <Typography variant="h5" sx={{ fontWeight: 700, color: "#111827" }}>
            {/* Approvers use this page to manage the opportunities they created */}
            {getSession().role === "approver" ? "My Opportunities" : "Dashboard"}
          </Typography>
          <SearchField value={search} onChange={handleSearchChange} placeholder="Search opportunities" width={SEARCH_WIDTH} />
        </Box>

        {/* ----- Greeting Banner ----- */}
        <Paper
          elevation={0}
          sx={{ ...BANNER, mb: { xs: 2.5, md: 4 } }}
        >
          <Box>
            <Typography variant="h4" sx={{ fontWeight: 800 }}>
              Hello, {firstName}!
            </Typography>
            <Typography sx={{ color: "#4B5563" }}>
              Track your submitted community service opportunities.
            </Typography>
          </Box>

          <Avatar src={greetingsImg} alt="" sx={BANNER_ART} />
        </Paper>

        {/* Approvers only: why this page lists only their earlier opportunities */}
        <ApproverRoleNote page="dashboard" sx={{ mb: 2 }} />

        {/* ---- TABS ---- */}
        <Tabs
          value={tab}
          onChange={handleTabChange}
          sx={{ mb: { xs: 2, md: 3 }, flexShrink: 0 }}
          {...SCROLLABLE_TABS}
          textColor="primary"
          indicatorColor="primary"
        >
          <Tab label={`Pending (${pending.length})`} sx={{ fontWeight: 600, color: 'brown'}} />
          <Tab label={`Approved (${approved.length})`} sx={{ fontWeight: 600 , color: 'green' }} />
          <Tab label={`Rejected (${rejected.length})`} sx={{ fontWeight: 600 , color: 'red'}} />
          <Tab label={`Cancelled (${cancelled.length})`} sx={{ fontWeight: 600 , color: '#4B5563'}} />
        </Tabs>
        <Divider sx={{ mb: { xs: 2, md: 3 }, flexShrink: 0 }} />

        {/* ---- SCROLLABLE OPPORTUNITIES SECTION ---- */}
        <Box sx={{ ...SCROLL_AREA, pr: { md: 2 }, pt: 0 }}>
          {loading ? (
            <CircularProgress />
          ) : loadError ? (
            <LoadError message={loadError} onRetry={fetchSubmissions} />
          ) : isApproverSession() && pending.length + approved.length + rejected.length + cancelled.length === 0 ? (
            <ApproverNothingYet />
          ) : tabData.length > 0 && currentData.length === 0 ? (
            <Box sx={{ textAlign: "center", py: 6 }}>
              <Typography sx={{ color: "#9CA3AF", fontSize: 16 }}>
                Nothing in this tab matches "{search}".
              </Typography>
            </Box>
          ) : currentData.length === 0 ? (
            <Box sx={{ textAlign: "center", py: 6 }}>
              <Typography sx={{ color: "#9CA3AF", fontSize: 16 }}>
                {tab === 0 && "No pending requests available"}
                {tab === 1 && "No approved requests available"}
                {tab === 2 && "No rejected requests available"}
                {tab === 3 && "No cancelled opportunities"}
              </Typography>
            </Box>
          ) : (
            <>
              {paginatedData.map(OpportunityCard)}
            </>
          )}
        </Box>

        {/* ---- PAGINATION CONTROLS (FIXED AT BOTTOM) ----
            L6: only shown when there is more than one page */}
        {totalPages > 1 && (
        <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 1, mt: { xs: 2, md: 4 }, pt: 2, borderTop: "1px solid #E5E7EB", flexShrink: 0 }}>
          <Button
            disabled={currentPage === 0}
            onClick={handlePrevPage}
            sx={{ textTransform: "none", fontWeight: 600 }}
          >
            ← Previous
          </Button>

          <Typography sx={{ color: "#6B7280", fontWeight: 600 }}>
            Page {currentPage + 1} of {totalPages}
          </Typography>

          <Button
            disabled={currentPage >= totalPages - 1}
            onClick={handleNextPage}
            sx={{ textTransform: "none", fontWeight: 600 }}
          >
            Next →
          </Button>
        </Box>
        )}
      </Box>

      {/* WITHDRAW / CANCEL CONFIRMATION */}
      <Dialog open={!!action} onClose={() => !acting && setAction(null)} fullWidth maxWidth="sm">
        <DialogTitle>
          {action?.type === "withdraw" ? "Withdraw this opportunity?" : "Cancel this opportunity?"}
        </DialogTitle>
        <DialogContent>
          <DialogContentText sx={{ mb: action?.type === "cancel" ? 2 : 0 }}>
            {action?.type === "withdraw"
              ? `"${action?.opp.Title}" will be deleted. This cannot be undone.`
              : `"${action?.opp.Title}" will be marked as cancelled. Registered students will see it as cancelled with your reason, and attendance can no longer be taken.`}
          </DialogContentText>
          {action?.type === "cancel" && (
            <TextField
              fullWidth
              multiline
              rows={3}
              label="Reason (shown to registered students)"
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              helperText={`3-500 characters (${cancelReason.trim().length}/500)`}
            />
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAction(null)} disabled={acting}>
            Keep it
          </Button>
          <Button
            variant="contained"
            color="error"
            disabled={acting || (action?.type === "cancel" && (cancelReason.trim().length < 3 || cancelReason.trim().length > 500))}
            onClick={confirmAction}
          >
            {acting ? "Working..." : action?.type === "withdraw" ? "Withdraw" : "Cancel Opportunity"}
          </Button>
        </DialogActions>
      </Dialog>
    </AppLayout>
  );
}
