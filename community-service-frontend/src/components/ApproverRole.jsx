// =============================================================================
// Approver role explanations
// -----------------------------------------------------------------------------
// Approvers are faculty members an admin has made reviewers. They approve or
// reject OTHER faculty members' opportunities and cannot create new ones. They
// keep managing the opportunities they created before becoming an approver,
// which is why My Opportunities, Announcements and Attendance are in their menu.
//
//   <ApproverRoleCard />            Approvals page: what the role can / can't do
//                                   (same text as the Settings Help & FAQ)
//   <ApproverRoleNote page="..." /> one-line note on the shared faculty pages
//                                   (renders nothing for regular faculty)
//   <ApproverNothingYet />          empty state when an approver has no
//                                   opportunities of their own
//
// Keep this text in step with the backend rules (opportunityController,
// communicationController) and the User Manual.
// =============================================================================

import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Box, Paper, Typography, IconButton, Collapse, Alert, Button } from "@mui/material";
import CheckCircleRoundedIcon from "@mui/icons-material/CheckCircleRounded";
import BlockRoundedIcon from "@mui/icons-material/BlockRounded";
import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";
import ExpandLessRoundedIcon from "@mui/icons-material/ExpandLessRounded";

import { getSession } from "../utils/auth";

export const isApproverSession = () => getSession().role === "approver";

// Shared with the Help & FAQ section on the Settings page (one source of text)
export const APPROVER_CAN = [
  "Approve or reject the pending opportunities other faculty members submit. Students only ever see approved ones.",
  "Check the details before approving, including that the type matches the work (it sets the icon students see).",
  "Give a reason when you reject, so the faculty member can fix and resubmit it.",
  "Look back at the opportunities you approved or rejected (tabs below).",
  "Undo an approval you made by mistake, as long as no students have registered and it hasn't started.",
  "Keep managing opportunities you created before becoming an approver: edit, withdraw or cancel them, post announcements and take attendance.",
];

export const APPROVER_CANNOT = [
  "Create new opportunities. Faculty members do that.",
  "Review your own opportunities. Another approver or an administrator does.",
  "Change a decision once students have registered (an administrator can cancel the opportunity instead). Rejections can't be undone, but the faculty member can fix and resubmit.",
  "Approve an opportunity after its start time has passed. It leaves your queue automatically and the faculty member can reschedule it.",
  "See other faculty members' announcements, registered students or attendance.",
];

// Remembered per browser; storage can be unavailable (private mode), so guard it
const COLLAPSED_KEY = "approverRoleCardCollapsed";
const readCollapsed = () => {
  try {
    return localStorage.getItem(COLLAPSED_KEY) === "true";
  } catch {
    return false;
  }
};
const writeCollapsed = (value) => {
  try {
    localStorage.setItem(COLLAPSED_KEY, String(value));
  } catch {
    // Not saved; the card simply opens expanded next time
  }
};

function RuleList({ items, icon }) {
  return (
    <Box component="ul" sx={{ listStyle: "none", p: 0, m: 0 }}>
      {items.map((text) => (
        <Box component="li" key={text} sx={{ display: "flex", gap: 1, mb: 1, alignItems: "flex-start" }}>
          {icon}
          <Typography variant="body2" sx={{ color: "#374151" }}>
            {text}
          </Typography>
        </Box>
      ))}
    </Box>
  );
}

// Approvals page: the full explanation, collapsible
export function ApproverRoleCard() {
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(readCollapsed);

  const toggle = () => {
    setCollapsed((prev) => {
      writeCollapsed(!prev);
      return !prev;
    });
  };

  return (
    <Paper
      elevation={0}
      sx={{ mt: 3, p: 2.5, borderRadius: "20px", border: "1px solid #D1FAE5", bgcolor: "#FFFFFF", flexShrink: 0 }}
    >
      <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <Typography sx={{ fontWeight: 700, color: "#0B3D2E" }}>Your role as an approver</Typography>
        <IconButton
          size="small"
          onClick={toggle}
          aria-expanded={!collapsed}
          aria-label={collapsed ? "Show role details" : "Hide role details"}
        >
          {collapsed ? <ExpandMoreRoundedIcon /> : <ExpandLessRoundedIcon />}
        </IconButton>
      </Box>

      <Collapse in={!collapsed}>
        <Typography variant="body2" sx={{ color: "#4B5563", mt: 1, mb: 2 }}>
          You review the community service opportunities other faculty members submit, so that only
          complete, appropriate opportunities reach students.
        </Typography>

        <Box sx={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
          <Box sx={{ flex: "1 1 300px" }}>
            <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1, color: "#047857" }}>
              You can
            </Typography>
            <RuleList
              items={APPROVER_CAN}
              icon={<CheckCircleRoundedIcon fontSize="small" sx={{ color: "#10B981", mt: "1px" }} />}
            />
          </Box>
          <Box sx={{ flex: "1 1 300px" }}>
            <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1, color: "#B91C1C" }}>
              You can't
            </Typography>
            <RuleList
              items={APPROVER_CANNOT}
              icon={<BlockRoundedIcon fontSize="small" sx={{ color: "#DC2626", mt: "1px" }} />}
            />
          </Box>
        </Box>

        <Button
          size="small"
          onClick={() => navigate("/settings#help")}
          sx={{ mt: 1, textTransform: "none", fontWeight: 600, color: "#0B3D2E" }}
        >
          More help: Settings &amp; Help
        </Button>
      </Collapse>
    </Paper>
  );
}

// One-line note for approvers on the shared faculty pages
const NOTES = {
  dashboard:
    "As an approver, you manage only the opportunities you created before becoming an approver. You can still edit, withdraw or cancel them; new opportunities are created by faculty.",
  messages:
    "As an approver, you can post and read announcements only for opportunities you created. Other faculty members' announcements stay between them and their registered students.",
  attendance:
    "As an approver, you take attendance only for opportunities you created. Other faculty members take attendance for their own.",
};

export function ApproverRoleNote({ page, sx }) {
  if (!isApproverSession()) return null;
  return (
    <Alert severity="info" sx={{ borderRadius: "14px", ...sx }}>
      {NOTES[page]}
    </Alert>
  );
}

// Empty state for an approver with no opportunities of their own.
// message: what is missing on this page (defaults to "any opportunities")
export function ApproverNothingYet({ message = "You don't have any opportunities of your own." }) {
  const navigate = useNavigate();
  return (
    <Box sx={{ textAlign: "center", py: 4, px: 2 }}>
      <Typography sx={{ color: "#4B5563", mb: 2 }}>
        {message} As an approver, your main work is reviewing other faculty members' submissions.
      </Typography>
      <Button
        variant="contained"
        onClick={() => navigate("/approver/dashboard")}
        sx={{ bgcolor: "#0B3D2E", textTransform: "none", fontWeight: 600, borderRadius: "12px", "&:hover": { bgcolor: "#0d4d38" } }}
      >
        Go to Approvals
      </Button>
    </Box>
  );
}
