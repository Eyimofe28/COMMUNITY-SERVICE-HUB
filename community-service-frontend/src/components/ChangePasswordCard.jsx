// =============================================================================
// Change Password card - used on the Settings page (F3) and the Admin Dashboard
// -----------------------------------------------------------------------------
// Current password + new password (with the live rules checklist) + confirm.
// The backend re-checks everything: the current password must be correct, the
// new one must meet the rules and differ from the current one.
//
// SECURITY: each field has a show/hide eye (PasswordField, U2); passwords only
// live in this component's state and are cleared after a successful change.
// A change signs out every other browser; this one switches to the fresh token
// the backend returns.
// API: POST /auth/change-password (any logged-in user)
// =============================================================================

import { useState } from "react";
import { Paper, Typography, Button, Alert, Stack, Box } from "@mui/material";

import api, { getErrorMessage } from "../api/axios";
import PasswordField from "./PasswordField";
import PasswordRequirements from "./PasswordRequirements";
import { isPasswordValid } from "../utils/passwordRules";
import { replaceToken } from "../utils/auth";

const EMPTY = { currentPassword: "", newPassword: "", confirmPassword: "" };

// wide: fields on the left, the password rules and the button on the right
// (used full-width on the admin Settings page)
export default function ChangePasswordCard({ title = "Change Password", wide = false }) {
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);
  // Result of the last attempt: { type: "success" | "error", text }
  const [status, setStatus] = useState(null);

  const handleChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  // Confirmation must match before anything is sent
  const mismatch = form.confirmPassword !== "" && form.confirmPassword !== form.newPassword;

  const handleSubmit = async () => {
    setStatus(null);
    if (form.newPassword !== form.confirmPassword) {
      setStatus({ type: "error", text: "New passwords do not match." });
      return;
    }

    setSaving(true);
    try {
      const res = await api.post("/auth/change-password", {
        currentPassword: form.currentPassword,
        newPassword: form.newPassword,
      });
      // Older tokens are now rejected (other devices are signed out);
      // keep this browser logged in with the fresh one
      replaceToken(res.data.token);
      setStatus({ type: "success", text: res.data.message });
      setForm(EMPTY);
    } catch (err) {
      setStatus({ type: "error", text: getErrorMessage(err, "Failed to change password.") });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Paper elevation={0} sx={{ p: 3, borderRadius: "20px", ...(wide && { boxShadow: "0 1px 2px rgba(11,61,46,0.06)" }) }}>
      <Typography variant="h6" sx={{ fontWeight: 700, mb: 2 }}>
        {title}
      </Typography>

      {status && (
        <Alert severity={status.type} sx={{ mb: 2 }} onClose={() => setStatus(null)}>
          {status.text}
        </Alert>
      )}

      <Box
        sx={
          wide
            ? { display: "grid", gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" }, columnGap: 4, rowGap: 2, alignItems: "start" }
            : { display: "flex", flexDirection: "column", gap: 2 }
        }
      >
      <Stack spacing={2}>
        <PasswordField
          fullWidth
          label="Current Password"
          name="currentPassword"
          autoComplete="current-password"
          value={form.currentPassword}
          onChange={handleChange}
        />
        <PasswordField
          fullWidth
          label="New Password"
          name="newPassword"
          autoComplete="new-password"
          value={form.newPassword}
          onChange={handleChange}
        />
        {!wide && <PasswordRequirements password={form.newPassword} />}
        <PasswordField
          fullWidth
          label="Confirm New Password"
          name="confirmPassword"
          autoComplete="new-password"
          value={form.confirmPassword}
          onChange={handleChange}
          error={mismatch}
          helperText={mismatch ? "Passwords do not match." : " "}
        />
      </Stack>
      <Stack spacing={2} sx={wide ? { bgcolor: "#F3F8F6", borderRadius: "14px", p: 2.5 } : undefined}>
        {wide && (
          <>
            <Typography variant="body2" sx={{ fontWeight: 700 }}>
              Your new password needs
            </Typography>
            <PasswordRequirements password={form.newPassword} />
            <Typography variant="caption" sx={{ color: "#6B7280" }}>
              Changing it signs you out on every other device.
            </Typography>
          </>
        )}
        <Button
          variant="contained"
          disabled={saving || !form.currentPassword || !isPasswordValid(form.newPassword) || mismatch}
          onClick={handleSubmit}
          sx={{ bgcolor: "#0B3D2E", py: 1.2, "&:hover": { bgcolor: "#0d4d38" } }}
        >
          {saving ? "Saving..." : "Change Password"}
        </Button>
      </Stack>
      </Box>
    </Paper>
  );
}
