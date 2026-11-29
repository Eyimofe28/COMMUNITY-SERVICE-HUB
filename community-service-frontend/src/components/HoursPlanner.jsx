// =============================================================================
// HoursPlanner - "Plan your remaining hours", the golden third tab of the student
// Service Progress page (next to Completed and Missed)
// -----------------------------------------------------------------------------
// The student enters how many semesters they have left and how many hours they
// can do per semester; the card shows how many hours per semester they need,
// whether their pace is enough, and the formulas behind it (utils/serviceProgress.js).
//
// Props: completed (recorded hours), upcoming (hours of registered opportunities
// whose attendance is not recorded yet), required (this student's requirement,
// set by admins - standard or transfer).
// The inputs are remembered in this browser only (per student), so the plan is
// still there next visit; nothing is sent to the server.
// =============================================================================

import { useEffect, useState } from "react";
import {
  Box,
  Paper,
  Typography,
  TextField,
  MenuItem,
  FormControlLabel,
  Switch,
  Alert,
  Accordion,
  AccordionSummary,
  AccordionDetails,
  Tooltip,
} from "@mui/material";
import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";

import {
  planHours,
  isValidPace,
  REQUIRED_HOURS,
  MAX_SEMESTERS,
  MAX_HOURS_PER_SEMESTER,
} from "../utils/serviceProgress";
import { formatHours } from "../utils/dates";
import { getSession } from "../utils/auth";

const GREEN = "#0B3D2E";
// Golden yellow accent of the planner (its tab on Service Progress, heading, border)
export const PLAN_GOLD = "#B7860B";

// Saved plan for this student in this browser (storage can be unavailable)
const storageKey = () => `hoursPlan:${getSession().userId || "anon"}`;
function readSaved() {
  try {
    return JSON.parse(localStorage.getItem(storageKey())) || {};
  } catch {
    return {};
  }
}

// A number formatted for the formulas: 37.5, 10, 2
const num = (n) => String(Number(n));

// One coloured part of the progress bar
function Segment({ value, color, label, required }) {
  if (value <= 0) return null;
  return (
    <Tooltip title={label} arrow>
      <Box sx={{ width: `${(value / required) * 100}%`, bgcolor: color, height: "100%" }} />
    </Tooltip>
  );
}

export default function HoursPlanner({ completed, upcoming = 0, required = REQUIRED_HOURS }) {
  const saved = readSaved();
  const [semesters, setSemesters] = useState(saved.semesters ?? 4);
  const [pace, setPace] = useState(saved.pace ?? "");
  const [includeUpcoming, setIncludeUpcoming] = useState(Boolean(saved.includeUpcoming));

  // Remember the inputs (per student, this browser only)
  useEffect(() => {
    try {
      localStorage.setItem(storageKey(), JSON.stringify({ semesters, pace, includeUpcoming }));
    } catch {
      // Not saved; the planner still works
    }
  }, [semesters, pace, includeUpcoming]);

  // The maths. Pace left empty -> plan with 0 so "needed per semester" still shows.
  const plan = planHours({
    completed,
    upcoming,
    includeUpcoming,
    semestersLeft: semesters,
    hoursPerSemester: pace === "" ? 0 : pace,
    required,
  });
  const paceEntered = pace !== "" && isValidPace(pace);
  const paceError = pace !== "" && !isValidPace(pace);

  // Bar segments, capped so they never pass the 60-hour mark
  const counted = Math.min(plan?.counted ?? completed, required);
  const recorded = Math.min(completed, counted);
  const fromUpcoming = counted - recorded;
  const fromPace = paceEntered ? Math.min(plan.planned, required - counted) : 0;

  return (
    <Paper elevation={0} sx={{ borderRadius: "24px", border: "1px solid #FDE68A", bgcolor: "#FFFDF5", p: 3, mb: 4 }}>
      <Typography variant="h6" sx={{ fontWeight: 700, color: PLAN_GOLD }}>
        Plan your remaining hours
      </Typography>
      <Typography variant="body2" sx={{ color: "#6B7280", mb: 2 }}>
        Enter how many semesters you have left and how many hours you can do each semester.
      </Typography>

      {/* INPUTS */}
      <Box sx={{ display: "flex", gap: 2, flexWrap: "wrap", alignItems: "flex-start" }}>
        <TextField
          select
          label="Semesters left"
          value={semesters}
          onChange={(e) => setSemesters(Number(e.target.value))}
          sx={{ width: 170 }}
          helperText="Including this one"
        >
          {Array.from({ length: MAX_SEMESTERS }, (_, i) => i + 1).map((s) => (
            <MenuItem key={s} value={s}>
              {s}
            </MenuItem>
          ))}
        </TextField>

        <TextField
          type="number"
          label="Hours you can do per semester"
          value={pace}
          onChange={(e) => setPace(e.target.value)}
          error={paceError}
          helperText={paceError ? `0-${MAX_HOURS_PER_SEMESTER}, in half-hour steps` : "Optional - to check your pace"}
          slotProps={{ htmlInput: { min: 0, max: MAX_HOURS_PER_SEMESTER, step: 0.5 } }}
          sx={{ width: 260 }}
        />

        <FormControlLabel
          sx={{ mt: 1 }}
          control={
            <Switch
              checked={includeUpcoming}
              onChange={(e) => setIncludeUpcoming(e.target.checked)}
              disabled={upcoming <= 0}
            />
          }
          label={
            upcoming > 0
              ? `Count the ${formatHours(upcoming)} I'm registered for`
              : "Count hours I'm registered for (none right now)"
          }
        />
      </Box>

      {/* RESULTS */}
      {plan && (
        <Box sx={{ mt: 2 }}>
          {plan.done ? (
            <Alert severity="success" sx={{ borderRadius: "14px" }}>
              You have reached your {num(required)}-hour requirement
              {includeUpcoming && completed < required ? " once your registered opportunities are recorded" : ""}.
            </Alert>
          ) : (
            <>
              <Typography sx={{ fontSize: 18, mb: 1.5 }}>
                You need <strong>{formatHours(plan.neededPerSemester)} per semester</strong> to finish your{" "}
                <strong>{formatHours(plan.remaining)}</strong> left in {semesters} semester{semesters === 1 ? "" : "s"}.
              </Typography>

              {paceEntered &&
                (plan.onTrack ? (
                  <Alert severity="success" sx={{ borderRadius: "14px" }}>
                    On track: at {formatHours(pace)} per semester you'll reach {formatHours(plan.projectedTotal)}
                    {plan.extra > 0 ? `, ${formatHours(plan.extra)} more than required` : ""}.
                  </Alert>
                ) : (
                  <Alert severity="warning" sx={{ borderRadius: "14px" }}>
                    At {formatHours(pace)} per semester you'll reach {formatHours(plan.projectedTotal)},{" "}
                    <strong>{formatHours(plan.shortfall)} short</strong>.{" "}
                    {plan.semestersAtPace
                      ? `That pace needs ${plan.semestersAtPace} semesters; to finish in ${semesters}, aim for ${formatHours(plan.neededPerSemester)} per semester.`
                      : `Aim for ${formatHours(plan.neededPerSemester)} per semester.`}
                  </Alert>
                ))}
            </>
          )}

          {/* BAR: recorded | registered (if counted) | planned at your pace | still missing */}
          <Box sx={{ display: "flex", height: 14, borderRadius: 7, overflow: "hidden", bgcolor: "#E5E7EB", mt: 2 }}>
            <Segment required={required} value={recorded} color={GREEN} label={`Recorded: ${formatHours(recorded)}`} />
            <Segment required={required} value={fromUpcoming} color="#10B981" label={`Registered: ${formatHours(fromUpcoming)}`} />
            <Segment required={required} value={fromPace} color="#A7F3D0" label={`Your plan: ${formatHours(fromPace)}`} />
          </Box>
          <Box sx={{ display: "flex", gap: 2, flexWrap: "wrap", mt: 1 }}>
            {[
              [GREEN, "Recorded"],
              ...(fromUpcoming > 0 ? [["#10B981", "Registered"]] : []),
              ...(fromPace > 0 ? [["#A7F3D0", "Your plan"]] : []),
              ["#E5E7EB", "Still needed"],
            ].map(([color, label]) => (
              <Box key={label} sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
                <Box sx={{ width: 12, height: 12, borderRadius: "3px", bgcolor: color }} />
                <Typography variant="caption" sx={{ color: "#4B5563" }}>
                  {label}
                </Typography>
              </Box>
            ))}
          </Box>

          {/* THE MATHS, with this student's numbers */}
          <Accordion disableGutters elevation={0} sx={{ mt: 2, border: "1px solid #E5E7EB", borderRadius: "14px !important", "&:before": { display: "none" } }}>
            <AccordionSummary expandIcon={<ExpandMoreRoundedIcon />}>
              <Typography sx={{ fontWeight: 600 }}>How this is calculated</Typography>
            </AccordionSummary>
            <AccordionDetails sx={{ pt: 0 }}>
              <Box component="ul" sx={{ m: 0, pl: 2.5, "& li": { mb: 0.75 } }}>
                <li>
                  <Typography variant="body2">
                    <strong>Remaining</strong> = required − counted = {num(required)} − {num(plan.counted)} ={" "}
                    <strong>{num(plan.remaining)}</strong> hours
                  </Typography>
                </li>
                <li>
                  <Typography variant="body2">
                    <strong>Needed per semester</strong> = remaining ÷ semesters, rounded up to the next half hour = {num(plan.remaining)} ÷{" "}
                    {semesters} → <strong>{num(plan.neededPerSemester)}</strong> hours (hours are recorded in half-hour steps)
                  </Typography>
                </li>
                {paceEntered && (
                  <>
                    <li>
                      <Typography variant="body2">
                        <strong>Projected total</strong> = counted + pace × semesters = {num(plan.counted)} + {num(pace)} × {semesters} ={" "}
                        <strong>{num(plan.projectedTotal)}</strong> hours
                      </Typography>
                    </li>
                    {!plan.done && plan.semestersAtPace !== null && (
                      <li>
                        <Typography variant="body2">
                          <strong>Semesters at your pace</strong> = remaining ÷ pace, rounded up = {num(plan.remaining)} ÷ {num(pace)} →{" "}
                          <strong>{plan.semestersAtPace}</strong>
                        </Typography>
                      </li>
                    )}
                  </>
                )}
              </Box>
              <Typography variant="caption" sx={{ color: "#6B7280", display: "block", mt: 1 }}>
                "Counted" is your recorded hours{includeUpcoming ? " plus the hours you're registered for" : ""}. Only recorded hours count toward the
                requirement until faculty take attendance.
              </Typography>
            </AccordionDetails>
          </Accordion>
        </Box>
      )}
    </Paper>
  );
}
