// =============================================================================
// Admin Settings - /admin/settings (admins only)
// -----------------------------------------------------------------------------
// Office contact (OfficeContactCard), the service hours requirement
// (RequiredHoursCard), current admins, add admin, handoff steps and change
// password. The other admin pages: Dashboard (AdminStatistics), Accounts,
// Users and Opportunities - see AdminPages.jsx and AdminLayout.
// =============================================================================

import { useEffect, useState } from "react";
import {
  Box,
  Paper,
  Typography,
  Button,
  TextField,
  Stack,
  Divider,
  Alert,
  CircularProgress,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogContentText,
  DialogActions,
} from "@mui/material";

import api, { getErrorMessage } from "../../api/axios";
import LoadError from "../../components/LoadError";
import { useFeedback } from "../../components/Feedback";
import PasswordRequirements from "../../components/PasswordRequirements";
import { isPasswordValid } from "../../utils/passwordRules";
import { validateName, validateEmail } from "../../utils/validation";
import { logout } from "../../utils/auth";
import ChangePasswordCard from "../../components/ChangePasswordCard";
import AdminLayout from "../../components/admin/AdminLayout";
import OfficeContactCard from "../../components/OfficeContactCard";
import RequiredHoursCard from "../../components/RequiredHoursCard";
import MaxCapacityCard from "../../components/MaxCapacityCard";
import AtRiskCard from "../../components/AtRiskCard";
import SemesterDatesCard from "../../components/SemesterDatesCard";
import PasswordField from "../../components/PasswordField";

const emptyAdminForm = { firstName: "", lastName: "", email: "", password: "" };

export default function AdminSettings() {
  const currentUserId = Number(localStorage.getItem("userId"));

  const [admins, setAdmins] = useState([]);
  const [loadingAdmins, setLoadingAdmins] = useState(true);

  const [adminForm, setAdminForm] = useState(emptyAdminForm);
  const [adminFormStatus, setAdminFormStatus] = useState(null);
  const [creating, setCreating] = useState(false);


  const [removeTarget, setRemoveTarget] = useState(null);
  // Removing an admin reports with a toast; a failed list load shows an error card
  const [adminsError, setAdminsError] = useState("");
  const feedback = useFeedback();


  const loadAdmins = async () => {
    setLoadingAdmins(true);
    setAdminsError("");
    try {
      const res = await api.get("/admin/admins");
      setAdmins(res.data.admins || []);
    } catch (err) {
      setAdminsError(getErrorMessage(err, "Failed to load admins."));
    } finally {
      setLoadingAdmins(false);
    }
  };

  useEffect(() => {
    loadAdmins();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- Add admin ----
  const adminErrors = {
    firstName: validateName(adminForm.firstName, "First name"),
    lastName: validateName(adminForm.lastName, "Last name"),
    email: validateEmail(adminForm.email),
  };

  const handleAdminFormChange = (e) => {
    setAdminForm({ ...adminForm, [e.target.name]: e.target.value });
  };

  const handleCreateAdmin = async () => {
    setAdminFormStatus(null);
    setCreating(true);
    try {
      const res = await api.post("/admin/create-admin", {
        ...adminForm,
        email: adminForm.email.trim().toLowerCase(),
      });
      setAdminFormStatus({ type: "success", text: res.data.message });
      setAdminForm(emptyAdminForm);
      loadAdmins();
    } catch (err) {
      setAdminFormStatus({ type: "error", text: err.response?.data?.message || "Failed to create admin." });
    } finally {
      setCreating(false);
    }
  };

  // ---- Remove admin ----
  const confirmRemoveAdmin = async () => {
    const target = removeTarget;
    setRemoveTarget(null);
    try {
      const res = await api.delete(`/admin/admins/${target.User_ID}`);
      if (res.data.removedSelf) {
        logout();
        return;
      }
      feedback.success(res.data.message);
      loadAdmins();
    } catch (err) {
      feedback.error(getErrorMessage(err, "Failed to remove admin."));
    }
  };

  const isLastAdmin = admins.length <= 1;

  return (
    <AdminLayout
      active="settings"
      title="Settings"
      subtitle="Office contact, hours requirement, student limit, at-risk limit, semester dates and admin access"
    >
      {/* Row 1: office contact | service hours requirement (009) | student limit (010) |
          at-risk limit (013) - two by two, four across on very wide screens */}
      <Box sx={{ display: "grid", gridTemplateColumns: { xs: "minmax(0, 1fr)", md: "repeat(2, minmax(0, 1fr))", xl: "repeat(4, minmax(0, 1fr))" }, gap: 3, mb: 3, alignItems: "stretch", "& > .MuiPaper-root": { mb: 0, boxShadow: "0 1px 2px rgba(11,61,46,0.06)" } }}>
        <OfficeContactCard />
        <RequiredHoursCard />
        <MaxCapacityCard />
        <AtRiskCard />
      </Box>

      {/* Semester months for the Dashboard (migration 011), full width */}
      <SemesterDatesCard />

      {/* Row 2: current admins + handoff steps | add an admin. Both columns are
          as tall as the taller one and the last card in each fills the rest,
          so tops and bottoms line up however many admins there are. */}
      <Box sx={{ display: "grid", gridTemplateColumns: { xs: "minmax(0, 1fr)", md: "repeat(2, minmax(0, 1fr))" }, gap: 3, mb: 3, alignItems: "stretch" }}>
        <Stack spacing={3}>
          <Paper elevation={0} sx={{ p: 3, borderRadius: "20px", boxShadow: "0 1px 2px rgba(11,61,46,0.06)" }}>
            <Typography variant="h6" sx={{ fontWeight: 700, mb: 2 }}>
              Current Admins
            </Typography>

            {adminsError ? (
              <LoadError message={adminsError} onRetry={loadAdmins} />
            ) : loadingAdmins ? (
              <Box sx={{ display: "flex", justifyContent: "center", py: 3 }}>
                <CircularProgress size={28} />
              </Box>
            ) : (
              // About four admins fit; more scroll inside the card
              <Stack divider={<Divider />} spacing={1.5} sx={{ maxHeight: 300, overflowY: "auto", pr: admins.length > 4 ? 1 : 0 }}>
                {admins.map((admin) => {
                  const isMe = admin.User_ID === currentUserId;
                  return (
                    <Box
                      key={admin.User_ID}
                      sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 2 }}
                    >
                      <Box sx={{ minWidth: 0 }}>
                        <Typography sx={{ fontWeight: 600 }}>
                          {admin.First_Name} {admin.Last_Name} {isMe && "(you)"}
                        </Typography>
                        <Typography variant="body2" sx={{ color: "#6B7280" }}>
                          {admin.Email}
                        </Typography>
                      </Box>

                      <Button
                        variant="outlined"
                        color="error"
                        size="small"
                        disabled={isLastAdmin}
                        onClick={() => setRemoveTarget(admin)}
                        sx={{ textTransform: "none", flexShrink: 0 }}
                      >
                        {isMe ? "Remove myself" : "Remove"}
                      </Button>
                    </Box>
                  );
                })}
              </Stack>
            )}

            {!loadingAdmins && isLastAdmin && (
              <Typography variant="body2" sx={{ color: "#6B7280", mt: 2 }}>
                You are the only admin. Add another admin before you can be removed.
              </Typography>
            )}
          </Paper>

          <Paper elevation={0} sx={{ p: 3, borderRadius: "20px", bgcolor: "#F0F9F5", flex: 1 }}>
            <Typography variant="h6" sx={{ fontWeight: 700, mb: 1 }}>
              Handing off admin access
            </Typography>
            <Typography component="ol" sx={{ color: "#374151", pl: 2.5, m: 0, "& li": { mb: 0.75 } }}>
              <li>Add the new admin below with a temporary password and share it with them privately.</li>
              <li>The new admin logs in and changes their password under "Change My Password".</li>
              <li>Once they confirm it works, click "Remove myself" next to your name.</li>
            </Typography>
          </Paper>
        </Stack>

        <Stack spacing={3}>
          <Paper elevation={0} sx={{ p: 3, borderRadius: "20px", boxShadow: "0 1px 2px rgba(11,61,46,0.06)", flex: 1 }}>
            <Typography variant="h6" sx={{ fontWeight: 700, mb: 2 }}>
              Add an Admin
            </Typography>

            {adminFormStatus && (
              <Alert severity={adminFormStatus.type} sx={{ mb: 2 }} onClose={() => setAdminFormStatus(null)}>
                {adminFormStatus.text}
              </Alert>
            )}

            <Stack spacing={2}>
              <Box sx={{ display: "flex", gap: 2 }}>
                <TextField
                  fullWidth
                  label="First Name"
                  name="firstName"
                  value={adminForm.firstName}
                  onChange={handleAdminFormChange}
                  error={!!adminForm.firstName && !!adminErrors.firstName}
                  helperText={adminForm.firstName && adminErrors.firstName}
                />
                <TextField
                  fullWidth
                  label="Last Name"
                  name="lastName"
                  value={adminForm.lastName}
                  onChange={handleAdminFormChange}
                  error={!!adminForm.lastName && !!adminErrors.lastName}
                  helperText={adminForm.lastName && adminErrors.lastName}
                />
              </Box>
              <TextField
                fullWidth
                label="MVSU Email"
                name="email"
                value={adminForm.email}
                onChange={handleAdminFormChange}
                error={!!adminForm.email && !!adminErrors.email}
                helperText={adminForm.email && adminErrors.email}
              />
              <PasswordField
                fullWidth
                label="Temporary Password"
                name="password"
                value={adminForm.password}
                onChange={handleAdminFormChange}
              />
              <PasswordRequirements password={adminForm.password} />
              <Button
                variant="contained"
                disabled={
                  creating ||
                  !isPasswordValid(adminForm.password) ||
                  Object.values(adminErrors).some(Boolean)
                }
                onClick={handleCreateAdmin}
                sx={{ bgcolor: "#0B3D2E", py: 1.2, "&:hover": { bgcolor: "#0d4d38" } }}
              >
                {creating ? "Adding..." : "Add Admin"}
              </Button>
            </Stack>
          </Paper>

        </Stack>
      </Box>

      {/* Row 3: change my password, full width (fields | rules + button) */}
      <ChangePasswordCard title="Change My Password" wide />

      {/* REMOVE CONFIRMATION */}
      <Dialog open={!!removeTarget} onClose={() => setRemoveTarget(null)}>
        <DialogTitle>Remove admin?</DialogTitle>
        <DialogContent>
          <DialogContentText>
            {removeTarget?.User_ID === currentUserId
              ? "This deletes your admin account and logs you out. Make sure the new admin can log in first."
              : `This deletes the admin account for ${removeTarget?.First_Name} ${removeTarget?.Last_Name} (${removeTarget?.Email}).`}
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setRemoveTarget(null)}>Cancel</Button>
          <Button variant="contained" color="error" onClick={confirmRemoveAdmin}>
            Remove
          </Button>
        </DialogActions>
      </Dialog>
    </AdminLayout>
  );
}
