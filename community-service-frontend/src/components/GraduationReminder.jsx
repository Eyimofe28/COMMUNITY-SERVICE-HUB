// =============================================================================
// GraduationReminder - student dashboard nudge about the expected graduation (G2)
// -----------------------------------------------------------------------------
// Shows only when it matters:
//   not set     -> "Add your expected graduation term" (info)
//   term passed -> "Your expected graduation (Spring 2026) has passed" (warning)
// "Set it" opens Settings > Account; "Not now" hides it until the next login
// (this browser tab only). Renders nothing while loading or if the request
// fails - a reminder should never get in the way.
// =============================================================================

import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Alert, Button, Box } from "@mui/material";
import api from "../api/axios";

const HIDDEN_KEY = "gradReminderHidden";

export default function GraduationReminder({ sx }) {
  const navigate = useNavigate();
  const [graduation, setGraduation] = useState(null);
  const [hidden, setHidden] = useState(() => {
    try {
      return sessionStorage.getItem(HIDDEN_KEY) === "1";
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (hidden) return undefined;
    let cancelled = false;
    api
      .get("/auth/me")
      .then((res) => !cancelled && setGraduation(res.data.graduation || null))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [hidden]);

  if (hidden || !graduation || (graduation.term && !graduation.passed)) return null;

  const hide = () => {
    try {
      sessionStorage.setItem(HIDDEN_KEY, "1");
    } catch {
      // Not remembered; hidden for now anyway
    }
    setHidden(true);
  };

  return (
    <Alert
      severity={graduation.passed ? "warning" : "info"}
      sx={{ borderRadius: "14px", flexShrink: 0, alignItems: "center", ...sx }}
      action={
        <Box sx={{ display: "flex", gap: 0.5 }}>
          <Button color="inherit" size="small" onClick={hide} sx={{ textTransform: "none" }}>
            Not now
          </Button>
          <Button color="inherit" size="small" onClick={() => navigate("/settings#account")} sx={{ textTransform: "none", fontWeight: 700 }}>
            Set it
          </Button>
        </Box>
      }
    >
      {graduation.passed
        ? `Your expected graduation (${graduation.term.label}) has passed. Update it so your hours plan stays right.`
        : "Add your expected graduation term so your hours planner can work out the semesters you have left."}
    </Alert>
  );
}
