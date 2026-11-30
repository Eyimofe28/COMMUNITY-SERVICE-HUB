// =============================================================================
// Users card (Admin Dashboard - Accounts tab) - P5b
// -----------------------------------------------------------------------------
// Lists every account with its role and status. Filter by role with the tabs,
// search by name or email, and promote/demote faculty with the Approver switch.
// Students have a "View hours" link to their record on the Student Hours page.
// Reset password (students and faculty, A1): after a confirmation, the server
// makes a temporary password that is shown here ONCE with a Copy button; the
// person must choose their own at their next login and is signed out everywhere.
//
// Promoting/demoting takes effect immediately (roles are read from the database
// on every request). A promoted approver keeps managing the opportunities they
// already created, but can no longer create new ones or approve their own.
//
// API (admins only): GET /admin/users, PATCH /admin/faculty/:userId/approver,
//   POST /admin/users/:userId/reset-password
// =============================================================================

import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Box,
  Paper,
  Typography,
  Stack,
  Divider,
  Tabs,
  Tab,
  Chip,
  Switch,
  Button,
  FormControlLabel,
  TextField,
  InputAdornment,
  CircularProgress,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogContentText,
  DialogActions,
} from "@mui/material";
import ContentCopyRoundedIcon from "@mui/icons-material/ContentCopyRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";

import api, { getErrorMessage } from "../api/axios";
import LoadError from "./LoadError";
import { useFeedback } from "./Feedback";

// Role filter tabs: label + which users each tab shows
const FILTERS = [
  { label: "All", match: () => true },
  { label: "Students", match: (u) => u.Role === "student" },
  { label: "Transfer requests", match: (u) => u.Role === "student" && u.Transfer_Status === "pending" },
  { label: "Faculty", match: (u) => u.Role === "faculty" && !u.Approver },
  { label: "Approvers", match: (u) => u.Role === "faculty" && u.Approver === true },
  { label: "Admins", match: (u) => u.Role === "admin" },
];

// Chip text + colour for a user's role (approvers are faculty with the flag on)
const roleChip = (u) => {
  if (u.Role === "admin") return { label: "Admin", bgcolor: "#FDE68A" };
  if (u.Role === "student") return { label: "Student", bgcolor: "#E5F6ED" };
  if (u.Approver) return { label: "Approver", bgcolor: "#DBEAFE" };
  return { label: "Faculty", bgcolor: "#E0E7FF" };
};

// Chip colour for an account status other than approved
const STATUS_COLORS = { pending: "#FEF9C3", declined: "#FEE2E2" };

// fill: stretch to the space the admin page gives it; only the list scrolls
export default function UsersCard({ fill = false }) {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  // Index into FILTERS
  const [filter, setFilter] = useState(0);
  // Text typed in the search box
  const [search, setSearch] = useState("");
  // User_ID whose Approver switch is being saved (disables that switch)
  const [savingId, setSavingId] = useState(null);
  // Action results are toasts; a failed load shows an error card with Try again
  const feedback = useFeedback();
  const navigate = useNavigate();
  const [loadError, setLoadError] = useState("");
  // Reset password: the user being confirmed, then the one-time result
  const [resetTarget, setResetTarget] = useState(null);
  const [resetResult, setResetResult] = useState(null); // { user, temporaryPassword }
  const [resetting, setResetting] = useState(false);

  const loadUsers = async () => {
    setLoadError("");
    try {
      const res = await api.get("/admin/users");
      setUsers(res.data.users || []);
    } catch (err) {
      setLoadError(getErrorMessage(err, "Failed to load users."));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadUsers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Promote (true) or demote (false) a faculty member, then refresh the list
  const setApprover = async (user, approver) => {
    setSavingId(user.User_ID);
    try {
      await api.patch(`/admin/faculty/${user.User_ID}/approver`, { approver });
      feedback.success(`${user.First_Name} ${user.Last_Name} is ${approver ? "now an approver" : "no longer an approver"}.`);
      await loadUsers();
    } catch (err) {
      feedback.error(getErrorMessage(err, "Failed to update approver status."));
    } finally {
      setSavingId(null);
    }
  };

  // Confirm / decline a student's transfer status ("confirmed" | "none"), then refresh
  const setTransfer = async (user, status) => {
    setSavingId(user.User_ID);
    try {
      const res = await api.patch(`/admin/students/${user.User_ID}/transfer`, { status });
      feedback.success(res.data.message);
      await loadUsers();
    } catch (err) {
      feedback.error(getErrorMessage(err, "Failed to update transfer status."));
    } finally {
      setSavingId(null);
    }
  };

  const resetPassword = async () => {
    setResetting(true);
    try {
      const res = await api.post(`/admin/users/${resetTarget.User_ID}/reset-password`);
      setResetResult({ user: resetTarget, temporaryPassword: res.data.temporaryPassword });
      setResetTarget(null);
      await loadUsers();
    } catch (err) {
      feedback.error(getErrorMessage(err, "Failed to reset the password."));
    } finally {
      setResetting(false);
    }
  };

  const copyPassword = async () => {
    try {
      await navigator.clipboard.writeText(resetResult.temporaryPassword);
      feedback.success("Temporary password copied.");
    } catch {
      feedback.error("Couldn't copy. Select the password and copy it instead.");
    }
  };

  // Users in the selected tab that match the search (name or email)
  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter(
      (u) =>
        FILTERS[filter].match(u) &&
        (!q || `${u.First_Name} ${u.Last_Name} ${u.Email}`.toLowerCase().includes(q))
    );
  }, [users, filter, search]);

  return (
    <Paper elevation={0} sx={{ p: 3, borderRadius: "20px", mb: fill ? 0 : 3, boxShadow: "0 1px 2px rgba(11,61,46,0.06)", ...(fill && { flex: { md: 1 }, minHeight: { md: 0 }, display: "flex", flexDirection: "column" }) }}>
      <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 2 }}>
        <Box>
          <Typography variant="h6" sx={{ fontWeight: 700 }}>
            Users
          </Typography>
          <Typography variant="body2" sx={{ color: "#6B7280" }}>
            Turn on <strong>Approver</strong> for faculty who should review opportunities.
          </Typography>
        </Box>
        <TextField
          size="small"
          placeholder="Search name or email"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          sx={{ width: 260 }}
          slotProps={{
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <SearchRoundedIcon fontSize="small" />
                </InputAdornment>
              ),
            },
          }}
        />
      </Box>


      <Tabs value={filter} onChange={(e, v) => setFilter(v)} variant="scrollable" sx={{ mt: 1 }}>
        {FILTERS.map((f) => (
          <Tab
            key={f.label}
            label={`${f.label} (${users.filter(f.match).length})`}
            sx={{ fontWeight: 600, textTransform: "none" }}
          />
        ))}
      </Tabs>

      {loadError ? (
        <LoadError message={loadError} onRetry={() => { setLoading(true); loadUsers(); }} sx={{ mt: 2 }} />
      ) : loading ? (
        <Box sx={{ display: "flex", justifyContent: "center", py: 3 }}>
          <CircularProgress size={28} />
        </Box>
      ) : visible.length === 0 ? (
        <Typography variant="body2" sx={{ color: "#6B7280", py: 2 }}>
          No users match.
        </Typography>
      ) : (
        <Stack
          divider={<Divider />}
          spacing={1.5}
          sx={{ mt: 2, overflowY: "auto", overflowX: "hidden", pr: 2, ...(fill ? { flex: { md: 1 }, minHeight: { md: 0 } } : { maxHeight: 420 }) }}
        >
          {visible.map((u) => {
            const chip = roleChip(u);
            const isFacultyMember = u.Role === "faculty";
            return (
              <Box
                key={u.User_ID}
                sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 2, flexWrap: "wrap" }}
              >
                <Box sx={{ minWidth: 0 }}>
                  <Typography sx={{ fontWeight: 600 }}>
                    {u.First_Name} {u.Last_Name}
                  </Typography>
                  <Typography variant="body2" sx={{ color: "#6B7280" }}>
                    {u.Email}
                  </Typography>
                  <Box sx={{ display: "flex", gap: 1, mt: 0.5, flexWrap: "wrap" }}>
                    <Chip size="small" label={chip.label} sx={{ bgcolor: chip.bgcolor }} />
                    {isFacultyMember && u.Faculty_Dept && <Chip size="small" variant="outlined" label={u.Faculty_Dept} />}
                    {u.Role === "student" && u.Transfer_Status === "confirmed" && (
                      <Chip size="small" label="Transfer" sx={{ bgcolor: "#E0E7FF" }} />
                    )}
                    {u.Role === "student" && u.Transfer_Status === "pending" && (
                      <Chip size="small" label="Transfer - waiting for confirmation" sx={{ bgcolor: "#FEF3C7" }} />
                    )}
                    {u.Must_Change_Password && (
                      <Chip size="small" label="Temporary password" sx={{ bgcolor: "#FEF3C7" }} />
                    )}
                    {u.Account_Status !== "approved" && (
                      <Chip
                        size="small"
                        label={u.Account_Status === "pending" ? "Pending approval" : "Declined"}
                        sx={{ bgcolor: STATUS_COLORS[u.Account_Status] }}
                      />
                    )}
                  </Box>
                </Box>

                {/* Transfer status - students only */}
                {u.Role === "student" && (
                  <Box sx={{ display: "flex", gap: 1 }}>
                    <Button size="small" onClick={() => navigate(`/admin/hours?student=${u.User_ID}`)} sx={{ textTransform: "none", color: "#0B3D2E" }}>
                      View hours
                    </Button>
                    {u.Transfer_Status === "pending" ? (
                      <>
                        <Button size="small" variant="contained" disabled={savingId !== null} onClick={() => setTransfer(u, "confirmed")}
                          sx={{ textTransform: "none", bgcolor: "#0B3D2E", "&:hover": { bgcolor: "#0d4d38" } }}>
                          Confirm transfer
                        </Button>
                        <Button size="small" variant="outlined" color="error" disabled={savingId !== null} onClick={() => setTransfer(u, "none")}
                          sx={{ textTransform: "none" }}>
                          Decline
                        </Button>
                      </>
                    ) : u.Transfer_Status === "confirmed" ? (
                      <Button size="small" disabled={savingId !== null} onClick={() => setTransfer(u, "none")} sx={{ textTransform: "none" }}>
                        Set to standard
                      </Button>
                    ) : (
                      <Button size="small" disabled={savingId !== null} onClick={() => setTransfer(u, "confirmed")} sx={{ textTransform: "none" }}>
                        Mark as transfer
                      </Button>
                    )}
                  </Box>
                )}

                {/* Approver switch - faculty only */}
                {isFacultyMember && (
                  <FormControlLabel
                    label="Approver"
                    labelPlacement="start"
                    control={
                      <Switch
                        checked={u.Approver === true}
                        disabled={savingId !== null}
                        onChange={(e) => setApprover(u, e.target.checked)}
                      />
                    }
                  />
                )}

                {/* Reset password - students and faculty (admins use Change password) */}
                {u.Role !== "admin" && (
                  <Button size="small" disabled={savingId !== null || resetting} onClick={() => setResetTarget(u)}
                    sx={{ textTransform: "none", color: "#6B7280" }}>
                    Reset password
                  </Button>
                )}
              </Box>
            );
          })}
        </Stack>
      )}

      {/* Confirm the reset */}
      <Dialog open={Boolean(resetTarget)} onClose={() => !resetting && setResetTarget(null)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 700 }}>Reset password?</DialogTitle>
        <DialogContent>
          <DialogContentText>
            {resetTarget?.First_Name} {resetTarget?.Last_Name} will get a temporary password and be signed out
            everywhere. Their current password stops working right away, and they'll choose a new one when
            they log in.
          </DialogContentText>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setResetTarget(null)} disabled={resetting} sx={{ textTransform: "none" }}>
            Cancel
          </Button>
          <Button variant="contained" onClick={resetPassword} disabled={resetting}
            sx={{ textTransform: "none", bgcolor: "#0B3D2E", "&:hover": { bgcolor: "#0d4d38" } }}>
            {resetting ? "Resetting..." : "Reset password"}
          </Button>
        </DialogActions>
      </Dialog>

      {/* The temporary password - shown once, cleared when closed */}
      <Dialog open={Boolean(resetResult)} onClose={() => setResetResult(null)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 700 }}>Temporary password</DialogTitle>
        <DialogContent>
          <DialogContentText sx={{ mb: 2 }}>
            Give this to {resetResult?.user.First_Name} {resetResult?.user.Last_Name} ({resetResult?.user.Email})
            in person or by phone. It is shown only once.
          </DialogContentText>
          <Box sx={{ display: "flex", alignItems: "center", gap: 1, bgcolor: "#F3F8F6", borderRadius: "12px", p: 1.5 }}>
            <Typography sx={{ flex: 1, fontFamily: "monospace", fontSize: 20, fontWeight: 700, letterSpacing: 1, userSelect: "all", wordBreak: "break-all" }}>
              {resetResult?.temporaryPassword}
            </Typography>
            <Button size="small" startIcon={<ContentCopyRoundedIcon />} onClick={copyPassword} sx={{ textTransform: "none", color: "#0B3D2E" }}>
              Copy
            </Button>
          </Box>
          <Typography variant="caption" sx={{ display: "block", mt: 1.5, color: "#6B7280" }}>
            When they log in with it, they must choose their own password before using the app.
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button variant="contained" onClick={() => setResetResult(null)}
            sx={{ textTransform: "none", bgcolor: "#0B3D2E", "&:hover": { bgcolor: "#0d4d38" } }}>
            Done
          </Button>
        </DialogActions>
      </Dialog>
    </Paper>
  );
}
