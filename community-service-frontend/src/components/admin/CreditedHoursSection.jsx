// =============================================================================
// CreditedHoursSection - "Credited hours" in a student's record (V1, admins)
// (called "credited" on screen: the Dashboard's "Verified hours" are the
// hours faculty recorded through attendance)
// -----------------------------------------------------------------------------
//   <CreditedHoursSection data={record} userId={id} onSaved={() => reload()} />
//
// Hours a student earned outside the portal (e.g. a paper log from before the
// portal was used) that the office has checked. An admin adds hours, the date
// they were earned and a note (the student can read it), and confirms. They
// count toward the total, clearance and at-risk status straight away.
//
// Credits are never edited: a mistaken one is removed with a reason and stays
// in the list (struck through) with who removed it and why.
// API: POST /api/admin/students/:id/hour-credits
//      PATCH /api/admin/hour-credits/:creditId/remove
// =============================================================================

import { useState } from "react";
import {
  Box,
  Paper,
  Typography,
  Button,
  TextField,
  Alert,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogContentText,
  DialogActions,
} from "@mui/material";
import AddRoundedIcon from "@mui/icons-material/AddRounded";

import api, { getErrorMessage } from "../../api/axios";
import { useFeedback } from "../Feedback";
import { CHART, fmt } from "../charts/ChartCard";
import { formatDate, formatTimestamp, todayOnCampus } from "../../utils/dates";

// Same limits as the server (controllers/hourCreditController.js)
const MIN_HOURS = 0.5;
const MAX_HOURS = 100;
const MIN_TEXT = 5;
const MAX_TEXT = 500;

const GREEN_BUTTON = { textTransform: "none", bgcolor: "#0B3D2E", borderRadius: "10px", "&:hover": { bgcolor: "#0d4d38" } };
const hoursLabel = (h) => `${fmt(h)} hour${Number(h) === 1 ? "" : "s"}`;

// Problems with the form, by field (empty object = ready to submit)
function problemsOf({ hours, earnedOn, note }, today) {
  const out = {};
  const h = Number(hours);
  if (hours === "" || !Number.isFinite(h) || h < MIN_HOURS || h > MAX_HOURS || !Number.isInteger(h * 2)) {
    out.hours = `${MIN_HOURS} to ${MAX_HOURS}, in half-hour steps`;
  }
  if (!earnedOn) out.earnedOn = "Required";
  else if (earnedOn > today) out.earnedOn = "Can't be in the future";
  const n = note.trim().length;
  if (n < MIN_TEXT) out.note = `At least ${MIN_TEXT} characters`;
  else if (n > MAX_TEXT) out.note = `At most ${MAX_TEXT} characters`;
  return out;
}

export default function CreditedHoursSection({ data, userId, onSaved }) {
  const feedback = useFeedback();
  const s = data.student;
  const today = todayOnCampus();
  const name = `${s.firstName} ${s.lastName}`;

  // Add form
  const empty = { hours: "", earnedOn: "", note: "" };
  const [form, setForm] = useState(null); // null = closed
  const [touched, setTouched] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState("");

  // Remove dialog
  const [removing, setRemoving] = useState(null); // the credit
  const [reason, setReason] = useState("");
  const [removeBusy, setRemoveBusy] = useState(false);
  const [removeError, setRemoveError] = useState("");

  const problems = form ? problemsOf(form, today) : {};
  const show = (field) => (touched ? problems[field] : undefined);
  const set = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }));

  const review = () => {
    setTouched(true);
    setServerError("");
    if (Object.keys(problems).length === 0) setConfirming(true);
  };

  const add = async () => {
    setSaving(true);
    try {
      const res = await api.post(`/admin/students/${userId}/hour-credits`, {
        hours: Number(form.hours),
        earnedOn: form.earnedOn,
        note: form.note.trim(),
      });
      feedback.success(res.data.message);
      setConfirming(false);
      setForm(null);
      setTouched(false);
      onSaved();
    } catch (err) {
      setConfirming(false);
      setServerError(getErrorMessage(err, "Failed to add the hours."));
    } finally {
      setSaving(false);
    }
  };

  const reasonOk = reason.trim().length >= MIN_TEXT && reason.trim().length <= MAX_TEXT;
  const remove = async () => {
    setRemoveBusy(true);
    setRemoveError("");
    try {
      const res = await api.patch(`/admin/hour-credits/${removing.id}/remove`, { reason: reason.trim() });
      feedback.success(res.data.message);
      setRemoving(null);
      onSaved();
    } catch (err) {
      setRemoveError(getErrorMessage(err, "Failed to remove the hours."));
    } finally {
      setRemoveBusy(false);
    }
  };

  const credits = data.credits || [];

  return (
    <Paper elevation={0} sx={{ border: `1px solid ${CHART.grid}`, borderRadius: "14px", p: 2, mb: 2 }}>
      <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 1, flexWrap: "wrap", mb: 0.5 }}>
        <Typography sx={{ fontWeight: 700 }}>Credited hours</Typography>
        {!form && (
          <Button size="small" startIcon={<AddRoundedIcon />} onClick={() => { setForm(empty); setTouched(false); setServerError(""); }}
            sx={{ textTransform: "none", color: "#0B3D2E" }}>
            Add hours
          </Button>
        )}
      </Box>
      <Typography variant="body2" sx={{ color: CHART.inkSecondary, mb: 1.5 }}>
        {data.creditedTotal > 0
          ? `${hoursLabel(data.creditedTotal)} credited by the office, included in the total above.`
          : "Hours earned outside the portal (e.g. a paper log) that the office has checked."}
      </Typography>

      {/* Add form: fields with their own messages, server problems in an Alert */}
      {form && (
        <Box sx={{ border: `1px dashed ${CHART.grid}`, borderRadius: "12px", p: 1.5, mb: 1.5 }}>
          <Box sx={{ display: "flex", gap: 1.5, flexWrap: "wrap" }}>
            <TextField size="small" type="number" label="Hours" value={form.hours} onChange={set("hours")}
              error={Boolean(show("hours"))} helperText={show("hours") || `${MIN_HOURS} to ${MAX_HOURS}`}
              slotProps={{ htmlInput: { min: MIN_HOURS, max: MAX_HOURS, step: 0.5 } }} sx={{ flex: "1 1 110px" }} />
            <TextField size="small" type="date" label="Date earned" value={form.earnedOn} onChange={set("earnedOn")}
              error={Boolean(show("earnedOn"))} helperText={show("earnedOn") || "When the service was done"}
              slotProps={{ inputLabel: { shrink: true }, htmlInput: { max: today } }} sx={{ flex: "1 1 170px" }} />
          </Box>
          <TextField size="small" fullWidth multiline minRows={2} label="How the hours were verified" value={form.note} onChange={set("note")}
            error={Boolean(show("note"))}
            helperText={show("note") || `The student can read this note. ${form.note.trim().length}/${MAX_TEXT}`}
            placeholder="e.g. Paper log from the Fall 2025 food drive, signed by the organiser"
            slotProps={{ htmlInput: { maxLength: MAX_TEXT } }} sx={{ mt: 1.5 }} />
          {serverError && <Alert severity="error" sx={{ mt: 1.5, borderRadius: "10px" }}>{serverError}</Alert>}
          <Box sx={{ display: "flex", justifyContent: "flex-end", gap: 1, mt: 1.5 }}>
            <Button onClick={() => setForm(null)} sx={{ textTransform: "none" }}>Cancel</Button>
            <Button variant="contained" onClick={review} sx={GREEN_BUTTON}>Add hours</Button>
          </Box>
        </Box>
      )}

      {/* Every credit, newest first; removed ones stay visible with the reason */}
      {credits.map((c) => (
        <Box key={c.id} sx={{ display: "flex", justifyContent: "space-between", gap: 2, py: 1, borderTop: `1px solid ${CHART.grid}` }}>
          <Box sx={{ minWidth: 0, opacity: c.removed ? 0.7 : 1 }}>
            <Typography variant="body2" sx={{ fontWeight: 600, overflowWrap: "anywhere", textDecoration: c.removed ? "line-through" : "none" }}>
              {c.note}
            </Typography>
            <Typography variant="caption" sx={{ display: "block", color: CHART.inkMuted }}>
              Earned {formatDate(c.earnedOn)} · added by {c.addedBy || "a removed admin account"} · {formatTimestamp(c.addedAt)}
            </Typography>
            {c.removed && (
              <Typography variant="caption" sx={{ display: "block", color: "#B91C1C", overflowWrap: "anywhere" }}>
                Removed by {c.removedBy || "a removed admin account"} · {formatTimestamp(c.removedAt)}: {c.removalReason}
              </Typography>
            )}
          </Box>
          <Box sx={{ textAlign: "right", flexShrink: 0 }}>
            <Typography variant="body2" sx={{ fontWeight: 700, fontVariantNumeric: "tabular-nums", textDecoration: c.removed ? "line-through" : "none", color: c.removed ? CHART.inkMuted : CHART.ink }}>
              +{fmt(c.hours)} h
            </Typography>
            {!c.removed && (
              <Button size="small" onClick={() => { setRemoving(c); setReason(""); setRemoveError(""); }}
                sx={{ textTransform: "none", color: "#B91C1C", minWidth: 0, px: 0.5 }}>
                Remove
              </Button>
            )}
          </Box>
        </Box>
      ))}

      {/* Confirm adding */}
      <Dialog open={confirming} onClose={() => !saving && setConfirming(false)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 700 }}>Add {form ? hoursLabel(form.hours) : ""} for {name}?</DialogTitle>
        <DialogContent>
          <DialogContentText>
            They count toward {s.firstName}'s total, clearance and at-risk status right away, and {s.firstName} will see them
            with your note. Credits can't be edited: a mistake is removed with a reason and stays in the history.
          </DialogContentText>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setConfirming(false)} disabled={saving} sx={{ textTransform: "none" }}>Back</Button>
          <Button variant="contained" onClick={add} disabled={saving} sx={GREEN_BUTTON}>
            {saving ? "Adding..." : "Add hours"}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Remove with a reason */}
      <Dialog open={Boolean(removing)} onClose={() => !removeBusy && setRemoving(null)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 700 }}>Remove {removing ? hoursLabel(removing.hours) : ""}?</DialogTitle>
        <DialogContent>
          <DialogContentText sx={{ mb: 2 }}>
            They stop counting toward {name}'s total. The entry stays in the history with your reason.
          </DialogContentText>
          <TextField autoFocus fullWidth multiline minRows={2} size="small" label="Reason" value={reason}
            onChange={(e) => setReason(e.target.value)}
            helperText={`At least ${MIN_TEXT} characters. ${reason.trim().length}/${MAX_TEXT}`}
            slotProps={{ htmlInput: { maxLength: MAX_TEXT } }} />
          {removeError && <Alert severity="error" sx={{ mt: 1.5, borderRadius: "10px" }}>{removeError}</Alert>}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setRemoving(null)} disabled={removeBusy} sx={{ textTransform: "none" }}>Cancel</Button>
          <Button variant="contained" onClick={remove} disabled={removeBusy || !reasonOk}
            sx={{ textTransform: "none", borderRadius: "10px", bgcolor: "#B91C1C", "&:hover": { bgcolor: "#991B1B" } }}>
            {removeBusy ? "Removing..." : "Remove hours"}
          </Button>
        </DialogActions>
      </Dialog>
    </Paper>
  );
}
