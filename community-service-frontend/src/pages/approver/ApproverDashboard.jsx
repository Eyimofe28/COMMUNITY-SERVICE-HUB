import { useEffect, useState } from "react";
import api from "../../api/axios";
import {
  Box,
  Typography,
  Paper,
  Button,
  Chip,
  Divider,
  Tabs,
  Tab,
  Avatar,
} from "@mui/material";

import FactCheckRoundedIcon from "@mui/icons-material/FactCheckRounded";

import Dialog from "@mui/material/Dialog";
import DialogTitle from "@mui/material/DialogTitle";
import DialogContent from "@mui/material/DialogContent";
import DialogActions from "@mui/material/DialogActions";
import TextField from "@mui/material/TextField";
import AppLayout from "../../components/app/AppLayout";
import { PANEL, HEADER, SEARCH_WIDTH, BANNER, BANNER_ART, SCROLL_AREA, SCROLLABLE_TABS } from "../../components/app/pageStyles";
import { formatDate, formatTimeRange, hasStarted } from "../../utils/dates";
import { getErrorMessage } from "../../api/axios";
import SearchField from "../../components/SearchField";
import LoadError from "../../components/LoadError";
import { useFeedback } from "../../components/Feedback";
import { ApproverRoleCard } from "../../components/ApproverRole";
import { matchesSearch, OPPORTUNITY_SEARCH_FIELDS } from "../../utils/search";
import OpportunityTypeIcon from "../../components/OpportunityTypeIcon";
import { typeLabel } from "../../utils/opportunityTypes";

export default function ApproverDashboard() {
  const firstName = localStorage.getItem("firstName") || "Approver";
  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  // Approval being undone (confirmation dialog), and whether the request is running
  const [undoTarget, setUndoTarget] = useState(null);
  const [undoing, setUndoing] = useState(false);
  const [selectedOpp, setSelectedOpp] = useState(null);
  const [rejectionReason, setRejectionReason] = useState("");
  const [rejected, setRejected] = useState([]);

  const [pending, setPending] = useState([]);
  const [approved, setApproved] = useState([]);
  const [tab, setTab] = useState(0);
  // Text in the header search box (L1); filters the list in every tab
  const [search, setSearch] = useState("");
  // Approve / reject results are toasts; a list that fails to load shows an
  // error card in its tab: { pending, approved, rejected } -> message or ""
  const feedback = useFeedback();
  const [loadErrors, setLoadErrors] = useState({ pending: "", approved: "", rejected: "" });
  const setLoadError = (list, message) => setLoadErrors((prev) => ({ ...prev, [list]: message }));

  // Get Pending opportunities
  const loadPending = async () => {
    setLoadError("pending", "");
    try {
      const res = await api.get(
        "/opportunity/pending"
      );
      setPending(res.data.pending || []);
    } catch (err) {
      setLoadError("pending", getErrorMessage(err, "Failed to load pending opportunities."));
    }
  };

  // Get Approved opportunities
  const loadApproved = async () => {
    setLoadError("approved", "");
    try {
      const res = await api.get(
            "/opportunity/approved-by-me"
    );

      setApproved(res.data.approved || []);
    } catch (err) {
      setLoadError("approved", getErrorMessage(err, "Failed to load the opportunities you approved."));
    }
  };
    // Get Rejected opportunities
    const loadRejected = async () => {
    setLoadError("rejected", "");
    try {
        const res = await api.get(
        "/opportunity/rejected-by-me"
        );
        setRejected(res.data.rejected || []);
    } catch (err) {
        setLoadError("rejected", getErrorMessage(err, "Failed to load the opportunities you rejected."));
    }
    };

    // Load the three lists once when the page opens (actions reload them)
    useEffect(() => {
    loadPending();
    loadApproved();
    loadRejected();
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

  const reject = async () => {
    if (!selectedOpp) return;

    try {
        await api.patch(
        `/opportunity/approve/${selectedOpp.Opportunity_ID}`,
        { status: "Rejected", rejectionReason }
        );
        feedback.success(`"${selectedOpp.Title}" was rejected.`);
    } catch (err) {
        feedback.error(getErrorMessage(err, "Failed to reject the opportunity."));
    } finally {
        setRejectModalOpen(false);
        setRejectionReason("");
        setSelectedOpp(null);

        loadPending();
        loadApproved();
        loadRejected();
    }
    };

  // Undo a mistaken approval: only while no student has registered and before it
  // starts (the server checks again). It goes back to the pending queue.
  const undoApproval = async () => {
    const opp = undoTarget;
    setUndoing(true);
    try {
      const res = await api.patch(`/opportunity/${opp.Opportunity_ID}/undo-approval`);
      feedback.success(res.data.message);
    } catch (err) {
      feedback.error(getErrorMessage(err, "Failed to undo the approval."));
    } finally {
      setUndoing(false);
      setUndoTarget(null);
      loadPending();
      loadApproved();
    }
  };

  const approve = async (opp) => {
    try {
      await api.patch(
        `/opportunity/approve/${opp.Opportunity_ID}`,
        { status: "Approved" }
      );
      feedback.success(`"${opp.Title}" was approved.`);
    } catch (err) {
      feedback.error(getErrorMessage(err, "Failed to approve the opportunity."));
    } finally {
      loadPending();
      loadApproved();
    }
  };

  // Each tab's list narrowed by the search box (all of it when the box is empty)
  const matches = (o) => matchesSearch(o, search, OPPORTUNITY_SEARCH_FIELDS);
  const visiblePending = pending.filter(matches);
  const visibleApproved = approved.filter(matches);
  const visibleRejected = rejected.filter(matches);
  const noMatches = (
    <Typography sx={{ color: "#6B7280", mt: 2 }}>Nothing in this tab matches "{search}".</Typography>
  );

  return (
    <AppLayout active="approvals">

      {/* MAIN CONTENT AREA - same white rounded panel as the faculty and student pages */}
      <Box sx={PANEL}>
        {/* HEADER */}
        <Box sx={{ ...HEADER, mb: 0 }}>
          <Typography variant="h4" sx={{ fontWeight: 700 }}>
            Approvals
          </Typography>
          <SearchField value={search} onChange={setSearch} placeholder="Search opportunities" width={SEARCH_WIDTH} />
        </Box>

        {/* HELLO BANNER */}
        <Paper
          sx={{
            ...BANNER,
            mt: { xs: 2, md: 3 },
            mb: 0,
            bgcolor: "#E8F5E9",
            boxShadow: "0 4px 12px rgba(0,0,0,0.05)",
          }}
        >
          <Box>
            <Typography sx={{ fontSize: { xs: "24px", md: "28px" }, fontWeight: "800" }}>
              Hello, {firstName}!
            </Typography>
            <Typography sx={{ color: "#4B5563", mt: 1 }}>
              Manage and approve community service opportunities.
            </Typography>
          </Box>

          {/* Approval badge: a built-in icon in the site greens (no outside image) */}
          <Avatar sx={{ ...BANNER_ART, bgcolor: "#D1FAE5" }} aria-label="Approvals">
            <FactCheckRoundedIcon sx={{ fontSize: 52, color: "#0B3D2E" }} />
          </Avatar>
        </Paper>

        {/* What approvers can and can't do (collapsible) */}
        <ApproverRoleCard />


        {/* NAV TABS */}
        <Tabs
          value={tab}
          onChange={(e, v) => setTab(v)}
          sx={{ mt: { xs: 2, md: 4 }, flexShrink: 0 }}
          {...SCROLLABLE_TABS}
          textColor="primary"
          indicatorColor="primary"
          bgcolor="#144C3A"
          borderRadius="10px"
          boxShadow="0 4px 12px rgba(0,0,0,0.05)"
        >
          <Tab label="Pending Opportunities" sx={{ fontWeight: 600 }} />
          <Tab label="Approved BY YOU" sx={{ fontWeight: 600 }} />
          <Tab label="Rejected BY YOU" sx={{ fontWeight: 600 }} />
        </Tabs>

        <Divider sx={{ mb: 3, flexShrink: 0 }} />
        
        {/* SCROLLABLE TAB CONTENT CONTAINER */}
        <Box sx={{ ...SCROLL_AREA, pr: { md: 2 }, pt: 0, pb: { md: 5.5 } }}>
          {/* TAB CONTENT */}
          {tab === 0 && (
            <>
              {loadErrors.pending ? (
                <LoadError message={loadErrors.pending} onRetry={loadPending} sx={{ mt: 2 }} />
              ) : pending.length === 0 ? (
                <Typography sx={{ color: "#6B7280", mt: 2 }}>
                  No pending opportunities.
                </Typography>
              ) : visiblePending.length === 0 ? (
                noMatches
              ) : (
                visiblePending.map((o) => (
                  <Paper
                    key={o.Opportunity_ID}
                    sx={{
                      p: { xs: 2, sm: 3 },
                      mb: { xs: 2, sm: 3 },
                      borderRadius: "20px",
                      boxShadow: "0 4px 20px rgba(0,0,0,0.06)",
                    }}
                  >
                    {/* TITLE + ICON */}
                    <Box sx={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "flex-start", gap: 1.5 }}>
                      <Box sx={{ display: "flex", gap: { xs: 1.5, sm: 2 }, minWidth: 0, flex: "1 1 240px" }}>
                        <Box
                          sx={{
                            width: 50,
                            height: 50,
                            bgcolor: "#E5F6ED",
                            borderRadius: "14px",
                            display: "flex",
                            justifyContent: "center",
                            alignItems: "center",
                            flexShrink: 0,
                          }}
                        >
                          <OpportunityTypeIcon type={o.Type} />
                        </Box>

                        <Box sx={{ minWidth: 0 }}>
                          <Typography sx={{ fontWeight: 700, fontSize: "18px" }}>
                            {o.Title}
                          </Typography>
                          <Typography sx={{ color: "#6B7280" }}>
                            {formatDate(o.Date)} • {formatTimeRange(o.Start_Time, o.End_Time)}
                          </Typography>
                          <Typography sx={{ color: "#4B5563", fontSize: "14px" }}>
                            Created by: {o.Person_In_Charge} • {typeLabel(o.Type)}
                          </Typography>

                        </Box>
                      </Box>

                      {hasStarted(o.Date, o.Start_Time) ? (
                        <Chip label="Start time passed" sx={{ bgcolor: "#FEE2E2", color: "#B91C1C" }} />
                      ) : (
                        <Chip label="Pending" sx={{ bgcolor: "#FEF9C3" }} />
                      )}
                    </Box>

                    <Divider sx={{ my: 2 }} />

                    <Typography sx={{ mb: 2 }}>{o.Description}</Typography>

                    <Box sx={{ display: "flex", gap: 2 }}>
                      <Button
                        variant="contained"
                        sx={{
                          bgcolor: "#166534",
                          "&:hover": { bgcolor: "#14532D" },
                        }}
                        // An event that has already started can no longer be approved (backend rule too)
                        disabled={hasStarted(o.Date, o.Start_Time)}
                        onClick={() => approve(o)}
                      >
                        Approve
                      </Button>

                      <Button
                        variant="outlined"
                        color="error"
                        onClick={() => {
                            setSelectedOpp(o);
                            setRejectModalOpen(true);
                        }}
                        >
                        Reject
                    </Button>

                    </Box>

                    {hasStarted(o.Date, o.Start_Time) && (
                      <Typography variant="body2" sx={{ color: "#B91C1C", mt: 1.5 }}>
                        This opportunity's start time has passed, so it can only be rejected.
                      </Typography>
                    )}
                  </Paper>
                ))
              )}
            </>
          )}

          {tab === 1 && (
            <>
              {loadErrors.approved ? (
                <LoadError message={loadErrors.approved} onRetry={loadApproved} sx={{ mt: 2 }} />
              ) : approved.length === 0 ? (
                <Typography sx={{ color: "#6B7280", mt: 2 }}>
                  No approved opportunities yet.
                </Typography>
              ) : visibleApproved.length === 0 ? (
                noMatches
              ) : (
                visibleApproved.map((o) => (
                  <Paper
                    key={o.Opportunity_ID}
                    sx={{
                      p: { xs: 2, sm: 3 },
                      mb: { xs: 2, sm: 3 },
                      borderRadius: "20px",
                      boxShadow: "0 4px 20px rgba(0,0,0,0.06)",
                    }}
                  >
                    {/* TITLE + ICON */}
                    <Box sx={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "flex-start", gap: 1.5 }}>
                      <Box sx={{ display: "flex", gap: { xs: 1.5, sm: 2 }, minWidth: 0, flex: "1 1 240px" }}>
                        <Box
                          sx={{
                            width: 50,
                            height: 50,
                            bgcolor: "#E5F6ED",
                            borderRadius: "14px",
                            display: "flex",
                            justifyContent: "center",
                            alignItems: "center",
                            flexShrink: 0,
                          }}
                        >
                          <OpportunityTypeIcon type={o.Type} />
                        </Box>

                        <Box sx={{ minWidth: 0 }}>
                          <Typography sx={{ fontWeight: 700, fontSize: "18px" }}>
                            {o.Title}
                          </Typography>
                          <Typography sx={{ color: "#6B7280" }}>
                            {formatDate(o.Date)} • {formatTimeRange(o.Start_Time, o.End_Time)}
                          </Typography>
                          <Typography sx={{ color: "#4B5563", fontSize: "14px" }}>
                            Created by: {o.Person_In_Charge} • {typeLabel(o.Type)}
                          </Typography>

                        </Box>
                      </Box>

                      <Chip
                        label="Approved"
                        sx={{ bgcolor: "#DCFCE7", color: "#166534" }}
                      />
                    </Box>

                    <Divider sx={{ my: 2 }} />

                    <Typography>{o.Description}</Typography>

                    {/* Undo: only while nobody has registered and before the start */}
                    <Box sx={{ mt: 2, display: "flex", flexWrap: "wrap", justifyContent: "flex-end", alignItems: "center", gap: 2 }}>
                      {hasStarted(o.Date, o.Start_Time) ? null : (o.Registered_Count ?? 0) === 0 ? (
                        <Button
                          variant="outlined"
                          onClick={() => setUndoTarget(o)}
                          sx={{ textTransform: "none", fontWeight: 600, borderRadius: "10px" }}
                        >
                          Undo approval
                        </Button>
                      ) : (
                        <Typography variant="body2" sx={{ color: "#6B7280" }}>
                          {o.Registered_Count} student{o.Registered_Count === 1 ? " has" : "s have"} registered, so this
                          approval can't be undone. An administrator can cancel it if needed.
                        </Typography>
                      )}
                    </Box>
                  </Paper>
                ))
              )}
            </>
          )}

          {tab === 2 && (
            <>
              {loadErrors.rejected ? (
                <LoadError message={loadErrors.rejected} onRetry={loadRejected} sx={{ mt: 2 }} />
              ) : rejected.length === 0 ? (
                <Typography sx={{ color: "#6B7280", mt: 2 }}>
                  No rejected opportunities yet.
                </Typography>
              ) : visibleRejected.length === 0 ? (
                noMatches
              ) : (
                visibleRejected.map((o) => (
                  <Paper
                    key={o.Opportunity_ID}
                    sx={{
                      p: { xs: 2, sm: 3 },
                      mb: { xs: 2, sm: 3 },
                      borderRadius: "20px",
                      boxShadow: "0 4px 20px rgba(0,0,0,0.06)",
                    }}
                  >
                    <Box sx={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "flex-start", gap: 1.5 }}>
                      <Box sx={{ display: "flex", gap: { xs: 1.5, sm: 2 }, minWidth: 0, flex: "1 1 240px" }}>
                        <Box
                          sx={{
                            width: 50,
                            height: 50,
                            bgcolor: "#FEE2E2",
                            borderRadius: "14px",
                            display: "flex",
                            justifyContent: "center",
                            alignItems: "center",
                            flexShrink: 0,
                          }}
                        >
                          <OpportunityTypeIcon type={o.Type} />
                        </Box>

                        <Box sx={{ minWidth: 0 }}>
                          <Typography sx={{ fontWeight: 700, fontSize: "18px" }}>
                            {o.Title}
                          </Typography>
                          <Typography sx={{ color: "#6B7280" }}>
                            {formatDate(o.Date)} • {formatTimeRange(o.Start_Time, o.End_Time)}
                          </Typography>
                          <Typography sx={{ color: "#4B5563", fontSize: "14px" }}>
                            Created by: {o.Person_In_Charge} • {typeLabel(o.Type)}
                          </Typography>

                        </Box>
                      </Box>

                      <Chip label="Rejected" sx={{ bgcolor: "#FECACA", color: "#B91C1C" }} />
                    </Box>

                    <Divider sx={{ my: 2 }} />

                    <Typography sx={{ mb: 1 }}>{o.Description}</Typography>
                    <Typography sx={{ color: "#B91C1C", fontWeight: 600 }}>
                      Reason: {o.Rejection_Reason}
                    </Typography>
                  </Paper>
                ))
              )}
            </>
          )}
        </Box>

        {/* UNDO APPROVAL CONFIRMATION */}
        <Dialog open={Boolean(undoTarget)} onClose={() => !undoing && setUndoTarget(null)} maxWidth="sm" fullWidth>
          <DialogTitle>Undo this approval?</DialogTitle>
          <DialogContent>
            <Typography>
              "{undoTarget?.Title}" will go back to the pending queue and disappear from students' lists until
              it is approved again. No students have registered yet, so nobody is affected.
            </Typography>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setUndoTarget(null)} disabled={undoing}>Keep it approved</Button>
            <Button variant="contained" onClick={undoApproval} disabled={undoing} sx={{ bgcolor: "#0B3D2E" }}>
              {undoing ? "Undoing..." : "Undo approval"}
            </Button>
          </DialogActions>
        </Dialog>

        {/* REJECTION MODAL */}
        <Dialog open={rejectModalOpen} onClose={() => setRejectModalOpen(false)}>
          <DialogTitle>Reject Opportunity</DialogTitle>

          <DialogContent>
            <TextField
              fullWidth
              multiline
              rows={3}
              placeholder="Enter reason for rejection..."
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
              sx={{ mt: 2 }}
            />
          </DialogContent>

          <DialogActions>
            <Button onClick={() => setRejectModalOpen(false)}>Cancel</Button>
            <Button
              variant="contained"
              color="error"
              disabled={!rejectionReason.trim()}
              onClick={reject}
            >
              Submit Rejection
            </Button>
          </DialogActions>
        </Dialog>
      </Box>
    </AppLayout>
  );
}
