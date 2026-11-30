// =============================================================================
// MaxCapacityCard - admins set the most students one opportunity can take
// -----------------------------------------------------------------------------
// Default 150 (migration 010). Faculty choose up to this number on the Create /
// Edit form; leaving it empty uses the maximum. Lowering it applies to new and
// edited opportunities - existing ones keep their capacity, so registered
// students are never pushed out (the save message says how many).
//
// API: GET / PUT /api/admin/settings/max-capacity
// =============================================================================

import { useEffect, useState } from "react";
import { Paper, Typography, TextField, Button, Box, CircularProgress } from "@mui/material";

import api, { getErrorMessage } from "../api/axios";
import { useFeedback } from "./Feedback";
import LoadError from "./LoadError";

export default function MaxCapacityCard() {
  const feedback = useFeedback();
  const [saved, setSaved] = useState(null); // { maxCapacity, ceiling }
  const [value, setValue] = useState("");
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);

  const load = () => {
    setLoadError("");
    api
      .get("/admin/settings/max-capacity")
      .then((res) => {
        setSaved(res.data);
        setValue(String(res.data.maxCapacity));
      })
      .catch((err) => setLoadError(getErrorMessage(err, "Failed to load the student limit.")));
  };

  useEffect(load, []);

  const n = Number(value);
  const valid = saved && value !== "" && Number.isInteger(n) && n >= 1 && n <= saved.ceiling;
  const changed = saved && n !== saved.maxCapacity;

  const save = async () => {
    setSaving(true);
    try {
      const res = await api.put("/admin/settings/max-capacity", { maxCapacity: n });
      setSaved({ ...saved, maxCapacity: res.data.maxCapacity });
      feedback.success(res.data.message);
    } catch (err) {
      feedback.error(getErrorMessage(err, "Failed to save the student limit."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Paper elevation={0} sx={{ p: 3, borderRadius: "20px", mb: 3 }}>
      <Typography variant="h6" sx={{ fontWeight: 700 }}>
        Student limit per opportunity
      </Typography>
      <Typography variant="body2" sx={{ color: "#6B7280", mb: 2 }}>
        The most students one opportunity can take. Faculty choose up to this number; leaving it empty uses it.
      </Typography>

      {loadError ? (
        <LoadError message={loadError} onRetry={load} />
      ) : !saved ? (
        <CircularProgress size={24} />
      ) : (
        <>
          <TextField
            type="number"
            label="Maximum students"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            error={value !== "" && !valid}
            helperText={
              value !== "" && !valid
                ? `A whole number from 1 to ${saved.ceiling}`
                : "Lowering it doesn't change opportunities that already exist"
            }
            slotProps={{ htmlInput: { min: 1, max: saved.ceiling, step: 1 } }}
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
