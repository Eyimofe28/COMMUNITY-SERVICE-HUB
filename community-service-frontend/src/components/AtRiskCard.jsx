// =============================================================================
// AtRiskCard - admins set when a student counts as "at risk" (G3)
// -----------------------------------------------------------------------------
// A student is at risk when the hours they still need, spread over the Spring
// and Fall semesters left before their expected graduation, are more than this
// many hours per semester. Default 30. The flag shows on Student Hours, the
// Dashboard's graduation figures and the student's own hours planner.
//
// API: GET / PUT /api/admin/settings/at-risk
// =============================================================================

import { useEffect, useState } from "react";
import { Paper, Typography, TextField, Button, Box, CircularProgress } from "@mui/material";

import api, { getErrorMessage } from "../api/axios";
import { useFeedback } from "./Feedback";
import LoadError from "./LoadError";

export default function AtRiskCard() {
  const feedback = useFeedback();
  const [saved, setSaved] = useState(null); // { limit, max }
  const [value, setValue] = useState("");
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);

  const load = () => {
    setLoadError("");
    api
      .get("/admin/settings/at-risk")
      .then((res) => {
        setSaved(res.data);
        setValue(String(res.data.limit));
      })
      .catch((err) => setLoadError(getErrorMessage(err, "Failed to load the at-risk limit.")));
  };

  useEffect(load, []);

  const n = Number(value);
  const valid = saved && value !== "" && n >= 1 && n <= saved.max && Number.isInteger(n * 2);
  const changed = saved && n !== saved.limit;

  const save = async () => {
    setSaving(true);
    try {
      const res = await api.put("/admin/settings/at-risk", { limit: n });
      setSaved({ ...saved, limit: res.data.limit });
      feedback.success(res.data.message);
    } catch (err) {
      feedback.error(getErrorMessage(err, "Failed to save the at-risk limit."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Paper elevation={0} sx={{ p: 3, borderRadius: "20px", mb: 3 }}>
      <Typography variant="h6" sx={{ fontWeight: 700 }}>
        At-risk limit
      </Typography>
      <Typography variant="body2" sx={{ color: "#6B7280", mb: 2 }}>
        Students who need more hours than this per semester before their expected graduation are flagged as at risk.
      </Typography>

      {loadError ? (
        <LoadError message={loadError} onRetry={load} />
      ) : !saved ? (
        <CircularProgress size={24} />
      ) : (
        <>
          <TextField
            type="number"
            label="Hours per semester"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            error={value !== "" && !valid}
            helperText={value !== "" && !valid ? `1 to ${saved.max}, in half-hour steps` : "Counts Spring and Fall semesters left, including this one"}
            slotProps={{ htmlInput: { min: 1, max: saved.max, step: 0.5 } }}
            fullWidth
          />
          <Box>
            <Button
              variant="contained"
              disabled={!changed || !valid || saving}
              onClick={save}
              sx={{ mt: 2, bgcolor: "#0B3D2E", textTransform: "none", fontWeight: 600, borderRadius: "10px", "&:hover": { bgcolor: "#0d4d38" } }}
            >
              {saving ? "Saving..." : "Save limit"}
            </Button>
          </Box>
        </>
      )}
    </Paper>
  );
}
