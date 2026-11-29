// =============================================================================
// RequiredHoursCard - admins set the service hours students must complete
// -----------------------------------------------------------------------------
// Two numbers: standard (first-year / continuing students) and transfer
// (students whose transfer status an admin confirmed). A change applies to
// every student of that type immediately, so the card says how many students
// each number affects and asks for confirmation before saving.
//
// API: GET / PUT /api/admin/settings/required-hours
// =============================================================================

import { useEffect, useState } from "react";
import {
  Paper,
  Typography,
  TextField,
  Button,
  Box,
  CircularProgress,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
} from "@mui/material";

import api, { getErrorMessage } from "../api/axios";
import { useFeedback } from "./Feedback";
import LoadError from "./LoadError";

const isValid = (value, limits) => {
  const n = Number(value);
  return value !== "" && Number.isFinite(n) && n >= limits.min && n <= limits.max && Number.isInteger(n * 2);
};

export default function RequiredHoursCard() {
  const feedback = useFeedback();
  // Saved values + student counts from the server
  const [saved, setSaved] = useState(null);
  const [form, setForm] = useState({ standard: "", transfer: "" });
  const [loadError, setLoadError] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = () => {
    setLoadError("");
    api
      .get("/admin/settings/required-hours")
      .then((res) => {
        setSaved(res.data);
        setForm({ standard: String(res.data.standard), transfer: String(res.data.transfer) });
      })
      .catch((err) => setLoadError(getErrorMessage(err, "Failed to load the hours requirement.")));
  };

  useEffect(load, []);

  const limits = saved?.limits || { min: 1, max: 500 };
  const changed =
    saved && (Number(form.standard) !== saved.standard || Number(form.transfer) !== saved.transfer);
  const valid = isValid(form.standard, limits) && isValid(form.transfer, limits);

  const save = async () => {
    setSaving(true);
    try {
      const res = await api.put("/admin/settings/required-hours", {
        standard: Number(form.standard),
        transfer: Number(form.transfer),
      });
      setSaved({ ...saved, ...res.data });
      feedback.success(res.data.message);
    } catch (err) {
      feedback.error(getErrorMessage(err, "Failed to save the hours requirement."));
    } finally {
      setSaving(false);
      setConfirming(false);
    }
  };

  const field = (key, label, count) => (
    <TextField
      type="number"
      label={label}
      value={form[key]}
      onChange={(e) => setForm({ ...form, [key]: e.target.value })}
      error={form[key] !== "" && !isValid(form[key], limits)}
      helperText={
        form[key] !== "" && !isValid(form[key], limits)
          ? `${limits.min}-${limits.max}, half-hour steps`
          : `Applies to ${count} student${count === 1 ? "" : "s"}`
      }
      slotProps={{ htmlInput: { min: limits.min, max: limits.max, step: 0.5 } }}
      sx={{ flex: "1 1 180px" }}
    />
  );

  return (
    <Paper elevation={0} sx={{ p: 3, borderRadius: "20px", mb: 3 }}>
      <Typography variant="h6" sx={{ fontWeight: 700 }}>
        Service hours requirement
      </Typography>
      <Typography variant="body2" sx={{ color: "#6B7280", mb: 2 }}>
        Hours students must complete. A change applies to every student of that type right away.
      </Typography>

      {loadError ? (
        <LoadError message={loadError} onRetry={load} />
      ) : !saved ? (
        <CircularProgress size={24} />
      ) : (
        <>
          <Box sx={{ display: "flex", gap: 2, flexWrap: "wrap" }}>
            {field("standard", "Standard students (hours)", saved.students.standard)}
            {field("transfer", "Transfer students (hours)", saved.students.transfer)}
          </Box>
          {saved.students.pending > 0 && (
            <Typography variant="body2" sx={{ color: "#92400E", mt: 1 }}>
              {saved.students.pending} transfer request{saved.students.pending === 1 ? " is" : "s are"} waiting for
              confirmation - see Students in the Users list.
            </Typography>
          )}
          <Button
            variant="contained"
            disabled={!changed || !valid || saving}
            onClick={() => setConfirming(true)}
            sx={{ mt: 2, bgcolor: "#0B3D2E", textTransform: "none", fontWeight: 600, borderRadius: "10px", "&:hover": { bgcolor: "#0d4d38" } }}
          >
            Save requirement
          </Button>
        </>
      )}

      {/* Confirm: the change affects students' progress immediately */}
      <Dialog open={confirming} onClose={() => !saving && setConfirming(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Change the hours requirement?</DialogTitle>
        <DialogContent>
          <Typography variant="body2">
            Standard: <strong>{saved?.standard}</strong> → <strong>{form.standard}</strong> hours (
            {saved?.students.standard} students)
            <br />
            Transfer: <strong>{saved?.transfer}</strong> → <strong>{form.transfer}</strong> hours (
            {saved?.students.transfer} students)
          </Typography>
          <Typography variant="body2" sx={{ color: "#6B7280", mt: 1.5 }}>
            Students' progress and planners use the new numbers as soon as you save.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirming(false)} disabled={saving}>
            Cancel
          </Button>
          <Button variant="contained" onClick={save} disabled={saving} sx={{ bgcolor: "#0B3D2E" }}>
            {saving ? "Saving..." : "Save"}
          </Button>
        </DialogActions>
      </Dialog>
    </Paper>
  );
}
