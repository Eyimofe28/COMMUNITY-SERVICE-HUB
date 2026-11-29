// =============================================================================
// Settings & Help - /settings for students, faculty and approvers
// -----------------------------------------------------------------------------
// Three sections on one page:
//   Account   - who you are (read-only; the office contact changes details)
//   Security  - change password (signs out every other device)
//   Help      - role-aware FAQ (components/HelpFaq.jsx); /settings#help jumps
//               straight here (e.g. from the approver role card)
// Admins change their password on the Admin Dashboard, under "Admins & Settings".
//
// API: GET /auth/me (account details, member since, office contact),
//      POST /auth/change-password
// =============================================================================

import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { Box, Paper, Typography, Stack, CircularProgress, Alert, Avatar, Chip } from "@mui/material";

import api, { getErrorMessage } from "../../api/axios";
import { getSession } from "../../utils/auth";
import { campusDateOf, formatDate } from "../../utils/dates";
import StudentSidebar from "../student/StudentSidebar";
import FacultySidebar from "../faculty/FacultySidebar";
import ChangePasswordCard from "../../components/ChangePasswordCard";
import HelpFaq from "../../components/HelpFaq";

// How each role is described on the page
const ROLE_LABELS = { student: "Student", faculty: "Faculty", approver: "Faculty (Approver)" };

// One label / value line in the Account card
function Detail({ label, value }) {
  return (
    <Box>
      <Typography variant="body2" sx={{ color: "#6B7280" }}>
        {label}
      </Typography>
      <Typography sx={{ fontWeight: 600, wordBreak: "break-word" }}>{value || "-"}</Typography>
    </Box>
  );
}

// Small heading above each section
function SectionTitle({ children, id }) {
  return (
    <Typography id={id} variant="overline" sx={{ display: "block", color: "#6B7280", fontWeight: 700, letterSpacing: 1, mb: 1 }}>
      {children}
    </Typography>
  );
}

const initialsOf = (account) =>
  `${account.firstName?.[0] || ""}${account.lastName?.[0] || ""}`.toUpperCase() || "?";

export default function SettingsPage() {
  // Account details from GET /auth/me
  const [account, setAccount] = useState(null);
  const [error, setError] = useState("");
  const location = useLocation();
  const helpRef = useRef(null);

  useEffect(() => {
    api
      .get("/auth/me")
      .then((res) => setAccount(res.data))
      .catch((err) => setError(getErrorMessage(err, "Failed to load your account.")));
  }, []);

  // /settings#help: scroll to the Help section once the page has content
  useEffect(() => {
    if (location.hash === "#help" && account && helpRef.current) {
      helpRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [location.hash, account]);

  const role = account?.role || getSession().role;
  const officeContact = account?.officeContact || "the Community Service office";

  // Students get the student sidebar; faculty and approvers the faculty one
  const sidebar = role === "student" ? <StudentSidebar active="settings" /> : <FacultySidebar active="settings" />;

  return (
    <Box sx={{ height: "100vh", bgcolor: "#F5F5F7", display: "flex", gap: 2, paddingLeft: 3 }}>
      {sidebar}

      <Box sx={{ flex: 1, bgcolor: "#fff", borderRadius: "30px", p: 3.5, overflow: "auto" }}>
        <Typography variant="h5" sx={{ fontWeight: 700, mb: 3 }}>
          Settings &amp; Help
        </Typography>

        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

        <Box sx={{ display: "flex", gap: 3, flexWrap: "wrap", alignItems: "flex-start", mb: 4 }}>
          {/* ACCOUNT (read-only) */}
          <Box sx={{ flex: "1 1 320px" }}>
            <SectionTitle>Account</SectionTitle>
            <Paper elevation={0} sx={{ p: 3, borderRadius: "20px", bgcolor: "#F0F9F5" }}>
              {!account ? (
                !error && <CircularProgress size={24} />
              ) : (
                <>
                  <Box sx={{ display: "flex", alignItems: "center", gap: 2, mb: 3 }}>
                    <Avatar sx={{ width: 64, height: 64, bgcolor: "#0B3D2E", fontSize: 24, fontWeight: 700 }}>
                      {initialsOf(account)}
                    </Avatar>
                    <Box>
                      <Typography variant="h6" sx={{ fontWeight: 700, lineHeight: 1.2 }}>
                        {account.firstName} {account.lastName}
                      </Typography>
                      <Chip
                        label={ROLE_LABELS[account.role] || account.role}
                        size="small"
                        sx={{ mt: 0.75, bgcolor: "#D1FAE5", color: "#065F46", fontWeight: 600 }}
                      />
                    </Box>
                  </Box>

                  <Stack spacing={2}>
                    <Detail label="Email" value={account.email} />
                    {account.department && <Detail label="Department" value={account.department} />}
                    {account.memberSince && (
                      <Detail label="Member since" value={formatDate(campusDateOf(account.memberSince))} />
                    )}
                    <Typography variant="body2" sx={{ color: "#6B7280" }}>
                      To change your name, email or department, contact {officeContact}.
                    </Typography>
                  </Stack>
                </>
              )}
            </Paper>
          </Box>

          {/* SECURITY */}
          <Box sx={{ flex: "1 1 380px" }}>
            <SectionTitle>Security</SectionTitle>
            <Box sx={{ border: "1px solid #E5E7EB", borderRadius: "20px" }}>
              <ChangePasswordCard />
            </Box>
            <Typography variant="body2" sx={{ color: "#6B7280", mt: 1, px: 1 }}>
              Changing your password signs you out on every other device.
            </Typography>
          </Box>
        </Box>

        {/* HELP & FAQ */}
        <Box ref={helpRef} sx={{ scrollMarginTop: 16 }}>
          <SectionTitle id="help">Help &amp; FAQ</SectionTitle>
          <Typography variant="body2" sx={{ color: "#6B7280", mb: 2 }}>
            Answers for your role. Still stuck? Contact {officeContact}.
          </Typography>
          <HelpFaq role={role} officeContact={officeContact} />
        </Box>
      </Box>
    </Box>
  );
}
