// =============================================================================
// SemesterDatesCard - admins choose the months of each semester
// -----------------------------------------------------------------------------
// The statistics dashboard groups opportunities into Spring / Summer / Fall by
// their date. Spring always starts in January and Fall always ends in
// December, so only two boundaries are chosen: the month Spring ends and the
// month Summer ends. A 12-month strip previews the split before saving.
//
// API: GET / PUT /api/admin/settings/semesters
// =============================================================================

import { useEffect, useState } from "react";
import { Paper, Typography, TextField, MenuItem, Button, Box, CircularProgress } from "@mui/material";

import api, { getErrorMessage } from "../api/axios";
import { useFeedback } from "./Feedback";
import LoadError from "./LoadError";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

// Terms from the two boundaries (same rule as the backend)
const termsFor = (springEnd, summerEnd) => [
  { key: "spring", label: "Spring", from: 1, to: springEnd },
  { key: "summer", label: "Summer", from: springEnd + 1, to: summerEnd },
  { key: "fall", label: "Fall", from: summerEnd + 1, to: 12 },
];

// Alternating tints so neighbouring terms stand apart; the name says which is which
const TINTS = { spring: "#D1FAE5", summer: "#F3F8F6", fall: "#A7F3D0" };

export default function SemesterDatesCard() {
  const feedback = useFeedback();
  const [saved, setSaved] = useState(null); // { springEndMonth, summerEndMonth }
  const [springEnd, setSpringEnd] = useState(5);
  const [summerEnd, setSummerEnd] = useState(7);
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);

  const load = () => {
    setLoadError("");
    api
      .get("/admin/settings/semesters")
      .then((res) => {
        setSaved(res.data);
        setSpringEnd(res.data.springEndMonth);
        setSummerEnd(res.data.summerEndMonth);
      })
      .catch((err) => setLoadError(getErrorMessage(err, "Failed to load the semester dates.")));
  };

  useEffect(load, []);

  // Spring can end January..October; Summer must end after Spring, by November
  const changeSpringEnd = (value) => {
    setSpringEnd(value);
    if (summerEnd <= value) setSummerEnd(value + 1);
  };

  const terms = termsFor(springEnd, summerEnd);
  const changed = saved && (springEnd !== saved.springEndMonth || summerEnd !== saved.summerEndMonth);

  const save = async () => {
    setSaving(true);
    try {
      const res = await api.put("/admin/settings/semesters", { springEndMonth: springEnd, summerEndMonth: summerEnd });
      setSaved({ springEndMonth: res.data.springEndMonth, summerEndMonth: res.data.summerEndMonth });
      feedback.success(res.data.message);
    } catch (err) {
      feedback.error(getErrorMessage(err, "Failed to save the semester dates."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Paper elevation={0} sx={{ p: 3, borderRadius: "20px", mb: 3, boxShadow: "0 1px 2px rgba(11,61,46,0.06)" }}>
      <Typography variant="h6" sx={{ fontWeight: 700 }}>
        Semester dates
      </Typography>
      <Typography variant="body2" sx={{ color: "#6B7280", mb: 2 }}>
        How the Dashboard groups opportunities into semesters (by each opportunity's date). Spring always starts in
        January and Fall always ends in December.
      </Typography>

      {loadError ? (
        <LoadError message={loadError} onRetry={load} />
      ) : !saved ? (
        <CircularProgress size={24} />
      ) : (
        <>
          <Box sx={{ display: "flex", gap: 2, flexWrap: "wrap", alignItems: "center", mb: 2.5 }}>
            <TextField select label="Spring ends in" value={springEnd} onChange={(e) => changeSpringEnd(Number(e.target.value))} sx={{ minWidth: 190 }}>
              {MONTHS.slice(0, 10).map((m, i) => (
                <MenuItem key={m} value={i + 1}>
                  {m}
                </MenuItem>
              ))}
            </TextField>
            <TextField select label="Summer ends in" value={summerEnd} onChange={(e) => setSummerEnd(Number(e.target.value))} sx={{ minWidth: 190 }}>
              {MONTHS.map((m, i) =>
                i + 1 > springEnd && i + 1 <= 11 ? (
                  <MenuItem key={m} value={i + 1}>
                    {m}
                  </MenuItem>
                ) : null
              )}
            </TextField>
            <Typography variant="body2" sx={{ color: "#4B5563" }}>
              Fall: {MONTHS[summerEnd]} - December
            </Typography>
            <Box sx={{ flex: 1 }} />
            <Button
              variant="contained"
              disabled={!changed || saving}
              onClick={save}
              sx={{ bgcolor: "#0B3D2E", textTransform: "none", fontWeight: 600, borderRadius: "10px", "&:hover": { bgcolor: "#0d4d38" } }}
            >
              {saving ? "Saving..." : "Save semester dates"}
            </Button>
          </Box>

          {/* Preview: the 12 months, grouped into the three terms */}
          <Box
            role="img"
            aria-label={terms.map((t) => `${t.label}: ${MONTHS[t.from - 1]} to ${MONTHS[t.to - 1]}`).join("; ")}
            sx={{ display: "flex", gap: "2px", borderRadius: "12px", overflow: "hidden" }}
          >
            {terms.map((t) => (
              <Box key={t.key} sx={{ flex: t.to - t.from + 1, bgcolor: TINTS[t.key], p: 1.25, minWidth: 0 }}>
                <Typography variant="body2" sx={{ fontWeight: 700, color: "#0B3D2E" }}>
                  {t.label}
                </Typography>
                <Box sx={{ display: "flex", justifyContent: "space-between", mt: 0.5 }}>
                  {Array.from({ length: t.to - t.from + 1 }, (_, i) => (
                    <Typography key={i} variant="caption" sx={{ color: "#374151", flex: 1, textAlign: "center" }}>
                      {MONTHS[t.from - 1 + i].slice(0, 3)}
                    </Typography>
                  ))}
                </Box>
              </Box>
            ))}
          </Box>
        </>
      )}
    </Paper>
  );
}
