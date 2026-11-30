// =============================================================================
// Set password page - /set-password (A1)
// -----------------------------------------------------------------------------
// Shown after logging in with a temporary password an admin gave out (Reset
// password on the admin Users page). The person chooses their own password
// before they can use anything else; the backend refuses every other request
// until they do (code PASSWORD_CHANGE_REQUIRED), so this page cannot be skipped.
//
// The temporary password just typed on the login page is passed here in memory
// (router state) so it isn't asked for twice; after a page reload it is asked
// for again. Nothing is stored in the browser.
// API: POST /auth/change-password (currentPassword = the temporary password)
// =============================================================================

import { useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { Box, Typography, Alert } from "@mui/material";

import api, { getErrorMessage } from "../../api/axios";
import { getSession, isLoggedIn, dashboardPathFor, mustChangePassword, setMustChangePassword, replaceToken, logout } from "../../utils/auth";
import { isPasswordValid } from "../../utils/passwordRules";
import PasswordField from "../../components/PasswordField";
import PasswordRequirements from "../../components/PasswordRequirements";
import { useFeedback } from "../../components/Feedback";
import AuthBackground from "../../components/auth/AuthBackground";
import AuthCard from "../../components/auth/AuthCard";
import TreeBlob from "../../components/auth/TreeBlob";
import ArrowButton from "../../components/auth/ArrowButton";

export default function SetPassword() {
  const navigate = useNavigate();
  const feedback = useFeedback();
  const handedOver = useLocation().state?.temporaryPassword || "";

  const [temporaryPassword, setTemporaryPassword] = useState(handedOver);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  if (!isLoggedIn()) return <Navigate to="/login" replace />;
  if (!mustChangePassword()) return <Navigate to={dashboardPathFor(getSession().role)} replace />;

  const mismatch = confirmPassword !== "" && confirmPassword !== newPassword;
  const sameAsTemporary = newPassword !== "" && newPassword === temporaryPassword;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSaving(true);
    try {
      const res = await api.post("/auth/change-password", { currentPassword: temporaryPassword, newPassword });
      replaceToken(res.data.token);
      setMustChangePassword(false);
      feedback.success("Your new password is set.");
      navigate(dashboardPathFor(getSession().role), { replace: true });
    } catch (err) {
      setError(getErrorMessage(err, "Failed to set your password."));
      setSaving(false);
    }
  };

  return (
    <AuthBackground>
      <AuthCard
        onBack={() => logout()}
        side={
          <>
            <TreeBlob width="78%" maxWidth={230} sx={{ mb: 3 }} />
            <Typography variant="h4" sx={{ fontWeight: 800, mb: 1 }}>
              One more step
            </Typography>
            <Typography sx={{ opacity: 0.8, maxWidth: 280 }}>
              Your password was reset by the Community Service office. Choose your own to keep your account
              private - the office never sees it.
            </Typography>
          </>
        }
      >
        <Box component="form" noValidate onSubmit={handleSubmit}>
          <Typography variant="h4" sx={{ mb: 0.5, fontWeight: 800, color: "#0B3D2E" }}>
            Choose a new password
          </Typography>
          <Typography sx={{ color: "#6B7280", mb: 3 }}>
            {getSession().firstName ? `Hi ${getSession().firstName}, you'll` : "You'll"} use it from now on.
          </Typography>

          {error && (
            <Alert severity="error" sx={{ mb: 2, borderRadius: "12px" }}>
              {error}
            </Alert>
          )}

          {/* Asked again only if the page was reloaded */}
          {!handedOver && (
            <PasswordField
              fullWidth
              label="Temporary password"
              autoComplete="current-password"
              sx={{ mb: 2 }}
              value={temporaryPassword}
              onChange={(e) => setTemporaryPassword(e.target.value)}
            />
          )}
          <PasswordField
            fullWidth
            label="New password"
            autoComplete="new-password"
            sx={{ mb: 1.5 }}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            error={sameAsTemporary}
            helperText={sameAsTemporary ? "Choose a password different from the temporary one." : undefined}
          />
          <PasswordRequirements password={newPassword} />
          <PasswordField
            fullWidth
            label="Confirm new password"
            autoComplete="new-password"
            sx={{ mt: 2, mb: 2 }}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            error={mismatch}
            helperText={mismatch ? "Passwords do not match." : " "}
          />

          <ArrowButton
            type="submit"
            disabled={saving || !temporaryPassword || !isPasswordValid(newPassword) || confirmPassword !== newPassword || sameAsTemporary}
          >
            {saving ? "Saving..." : "Set password"}
          </ArrowButton>
        </Box>
      </AuthCard>
    </AuthBackground>
  );
}
