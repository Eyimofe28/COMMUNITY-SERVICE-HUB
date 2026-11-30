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
// set by admins - standard or transfer), graduation (from GET /auth/me, G2).
//
// Semesters left: with an expected graduation term set, it is worked out by the
// server (Spring and Fall from this semester through graduation, or including
// Summers when "I'll take summer classes" is on) and shown instead of the
// dropdown. Without one - or if it has passed - the student picks it by hand.
// At risk: if the hours needed per semester are above the office's limit
// (admin-set), the planner says so - the same rule as the admin's list.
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
import { Link as RouterLink } from "react-router-dom";
import Link from "@mui/material/Link";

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

export default function HoursPlanner({ completed, upcoming = 0, required = REQUIRED_HOURS, graduation = null }) {
  const saved = readSaved();
  const [manualSemesters, setManualSemesters] = useState(saved.semesters ?? 4);
  const [pace, setPace] = useState(saved.pace ?? "");
  const [includeUpcoming, setIncludeUpcoming] = useState(Boolean(saved.includeUpcoming));
  const [includeSummer, setIncludeSummer] = useState(Boolean(saved.includeSummer));

  // Remember the inputs (per student, this browser only)
  useEffect(() => {
    try {
      localStorage.setItem(storageKey(), JSON.stringify({ semesters: manualSemesters, pace, includeUpcoming, includeSummer }));
    } catch {
      // Not saved; the planner still works
    }
  }, [manualSemesters, pace, includeUpcoming, includeSummer]);

  // Semesters left: from the graduation term when it is set and still ahead
  const fromTerm = Boolean(graduation?.term && !graduation.passed && graduation.semestersLeft > 0);
  const summersAdd = fromTerm && graduation.semestersLeftWithSummer > graduation.semestersLeft;
  const semesters = fromTerm
    ? includeSummer && summersAdd
      ? graduation.semestersLeftWithSummer
      : graduation.semestersLeft
    : manualSemesters;
  const atRiskLimit = graduation?.atRiskLimit;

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
        {fromTerm
          ? "Your semesters left come from your expected graduation. Enter how many hours you can do each semester."
          : "Enter how many semesters you have left and how many hours you can do each semester."}
      </Typography>

      {/* Expected graduation: passed -> ask to update; not set -> point to Settings */}
      {graduation?.passed && (
        <Alert severity="warning" sx={{ borderRadius: "14px", mb: 2 }}>
          Your expected graduation ({graduation.term.label}) has passed.{" "}
          <Link component={RouterLink} to="/settings#account" sx={{ fontWeight: 700, color: "inherit" }}>Update it in Settings</Link>, or
          enter your semesters left below.
        </Alert>
      )}

      {/* INPUTS */}
      <Box sx={{ display: "flex", gap: 2, flexWrap: "wrap", alignItems: "flex-start" }}>
        {fromTerm ? (
          <Box sx={{ border: "1px solid #FDE68A", bgcolor: "#fff", borderRadius: "12px", px: 2, py: 1.25, minWidth: 220 }}>
            <Typography variant="caption" sx={{ color: "#6B7280" }}>
              Graduating {graduation.term.label}
            </Typography>
            <Typography sx={{ fontWeight: 700 }}>
              {semesters} semester{semesters === 1 ? "" : "s"} left
            </Typography>
            <Typography variant="caption" sx={{ color: "#6B7280" }}>
              Including this one ·{" "}
              <Link component={RouterLink} to="/settings#account" sx={{ color: PLAN_GOLD, fontWeight: 600 }}>Change</Link>
            </Typography>
          </Box>
        ) : (
          <TextField
            select
            label="Semesters left"
            value={manualSemesters}
            onChange={(e) => setManualSemesters(Number(e.target.value))}
            sx={{ width: 170 }}
            helperText={
              graduation && !graduation.term ? (
                <>
                  Including this one.{" "}
                  <Link component={RouterLink} to="/settings#account" sx={{ color: PLAN_GOLD, fontWeight: 600 }}>
                    Set your graduation
                  </Link>{" "}
                  to fill this in.
                </>
              ) : (
                "Including this one"
              )
            }
          >
            {Array.from({ length: MAX_SEMESTERS }, (_, i) => i + 1).map((s) => (
              <MenuItem key={s} value={s}>
                {s}
              </MenuItem>
            ))}
          </TextField>
        )}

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

        {/* Summers count only if the student plans to take summer classes */}
        {summersAdd && (
          <FormControlLabel
            sx={{ mt: 1 }}
            control={<Switch checked={includeSummer} onChange={(e) => setIncludeSummer(e.target.checked)} />}
            label="I'll take summer classes"
          />
        )}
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

              {/* At risk: the same rule the office uses (admin-set limit) */}
              {atRiskLimit && plan.neededPerSemester > atRiskLimit && (
                <Alert severity="error" sx={{ borderRadius: "14px", mb: 1.5 }}>
                  That's more than {formatHours(atRiskLimit)} per semester, which the Community Service office considers hard to
                  reach. {fromTerm ? "Plan extra opportunities early, and talk to the office about your graduation timeline." : "Plan extra opportunities early, or talk to the office."}
                </Alert>
              )}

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
