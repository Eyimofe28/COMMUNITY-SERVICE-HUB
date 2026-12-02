// =============================================================================
// Admin Dashboard - statistics (/admin/dashboard)
// -----------------------------------------------------------------------------
// Aggregated participation for the chosen semester (or all time), from
// GET /api/admin/statistics (see statisticsController for every formula):
//   - figure cards: registrations, attendees, verified hours, attendance rate
//     (pooled), each compared with the previous semester
//   - verified hours over time, hours by opportunity type (each with a table)
//   - per-opportunity table (sortable, searchable, CSV export)
//   - student engagement: group figures only, groups under 5 shown as "<5"
//   - needs attention: accounts, transfer requests and opportunities waiting
//   - confidence on rates and the median as a plain label - High / Moderate /
//     Low, from how wide the 95% range is - with an amber flag for Low; the
//     semester change says "likely a real change" or "could be chance" (grey,
//     not green/red, when it could be chance). Exact ranges are only in
//     tooltips, Table views and the CSV export.
// The semester filter scopes everything on the page; while new numbers load,
// the page keeps the old ones at reduced opacity (no jump).
// =============================================================================

import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Box,
  Paper,
  Typography,
  TextField,
  MenuItem,
  Button,
  LinearProgress,
  TableSortLabel,
  CircularProgress,
  ButtonBase,
  Tooltip,
  Accordion,
  AccordionSummary,
  AccordionDetails,
} from "@mui/material";
import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";
import WarningAmberRoundedIcon from "@mui/icons-material/WarningAmberRounded";
import TrendingUpRoundedIcon from "@mui/icons-material/TrendingUpRounded";
import TrendingDownRoundedIcon from "@mui/icons-material/TrendingDownRounded";
import FileDownloadRoundedIcon from "@mui/icons-material/FileDownloadRounded";
import ChevronRightRoundedIcon from "@mui/icons-material/ChevronRightRounded";

import api, { getErrorMessage } from "../../api/axios";
import AdminLayout from "../../components/admin/AdminLayout";
import LoadError from "../../components/LoadError";
import SearchField from "../../components/SearchField";
import ChartCard, { CHART, DataTable, fmt } from "../../components/charts/ChartCard";
import AreaTrend, { periodLabel } from "../../components/charts/AreaTrend";
import BarList from "../../components/charts/BarList";
import OpportunityTypeIcon from "../../components/OpportunityTypeIcon";
import { typeLabel } from "../../utils/opportunityTypes";
import { formatDate, hasStarted } from "../../utils/dates";
import { getSession } from "../../utils/auth";

const card = { p: 3, borderRadius: "20px", boxShadow: "0 1px 2px rgba(11,61,46,0.06)" };

// "64.6 - 98.5%" from { low, high }
const range = (ci, suffix = "%") => (ci ? `${fmt(ci.low)} - ${fmt(ci.high)}${suffix}` : null);

// How sure a figure is, from the width of its 95% range:
//   rates  - width in percentage points: <= 10 High, <= 25 Moderate, else Low
//   hours  - width as a share of the value itself, same cut-offs (in %)
const LEVELS = {
  high: { label: "High confidence" },
  moderate: { label: "Moderate confidence" },
  low: { label: "Low confidence" },
};
function confidenceOf(ci, value, kind = "rate") {
  if (!ci) return null;
  const width = kind === "rate" ? ci.high - ci.low : ((ci.high - ci.low) / Math.max(Math.abs(value || 0), 1)) * 100;
  return width <= 10 ? "high" : width <= 25 ? "moderate" : "low";
}

// The label: quiet text for High / Moderate, an amber flag for Low. The exact
// range is in its tooltip (and in the Table views / CSV).
// wrap: let the Low pill break onto two lines in narrow spots (e.g. a small tile)
function Confidence({ ci, value, kind = "rate", records, suffix = "%", wrap = false }) {
  const level = confidenceOf(ci, value, kind);
  if (!level) return null;
  const tip = `95% range ${range(ci, suffix)}${records ? ` (from ${records} records)` : ""}`;
  return (
    <Tooltip arrow title={tip}>
      {level === "low" ? (
        <Box
          tabIndex={0}
          component="span"
          aria-label={`${LEVELS.low.label}. ${tip}`}
          sx={{
            display: "inline-flex",
            alignItems: "center",
            gap: 0.5,
            px: 1,
            py: 0.25,
            borderRadius: "999px",
            bgcolor: "#FEF3C7",
            color: "#92400E",
            fontSize: 12,
            fontWeight: 600,
            whiteSpace: wrap ? "normal" : "nowrap",
            maxWidth: "100%",
            lineHeight: 1.3,
            outline: "none",
            "&:focus-visible": { boxShadow: "0 0 0 2px #FDE68A" },
          }}
        >
          <WarningAmberRoundedIcon sx={{ fontSize: 15 }} aria-hidden="true" />
          {LEVELS.low.label}
          {records ? ` · ${records} records` : ""}
        </Box>
      ) : (
        <Typography
          tabIndex={0}
          component="span"
          aria-label={`${LEVELS[level].label}. ${tip}`}
          variant="caption"
          sx={{ color: CHART.inkMuted, whiteSpace: "nowrap", outline: "none", "&:focus-visible": { textDecoration: "underline" } }}
        >
          {LEVELS[level].label}
        </Typography>
      )}
    </Tooltip>
  );
}

// ---------- Figure card (label, value, change vs previous semester) ----------
// ci: 95% range of the value (shown as a confidence label); records: how many
// records it is based on; change: { significant } for the rate change
function StatTile({ label, value, suffix = "", previous, previousLabel, isRate, hint, ci, records, change }) {
  const has = typeof value === "number" && typeof previous === "number";
  const delta = has ? Math.round((value - previous) * 10) / 10 : null;
  const up = delta > 0;
  const down = delta < 0;
  // A change that could be chance is shown in grey, not as good/bad news
  const notSignificant = change && !change.significant;
  const color = notSignificant ? CHART.inkMuted : up ? "#15803D" : down ? "#B91C1C" : CHART.inkMuted;
  const Icon = up ? TrendingUpRoundedIcon : down ? TrendingDownRoundedIcon : null;
  return (
    <Paper elevation={0} sx={{ ...card, display: "flex", flexDirection: "column", gap: 0.5 }}>
      <Typography variant="body2" sx={{ color: CHART.inkSecondary, fontWeight: 600 }}>
        {label}
      </Typography>
      <Typography sx={{ fontSize: 32, fontWeight: 800, color: CHART.ink, lineHeight: 1.15 }}>
        {value === null || value === undefined ? "-" : `${fmt(value)}${suffix}`}
      </Typography>
      {ci && (
        <Box sx={{ mt: -0.25 }}>
          <Confidence ci={ci} value={value} records={records} />
        </Box>
      )}
      {previousLabel ? (
        <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, color }}>
          {Icon && <Icon sx={{ fontSize: 18 }} aria-hidden="true" />}
          <Typography variant="caption" sx={{ color, fontWeight: 600 }}>
            {delta === null
              ? `No data for ${previousLabel}`
              : `${delta > 0 ? "+" : ""}${fmt(delta)}${isRate ? " pts" : ""} vs ${previousLabel}${
                  change ? (change.significant ? " · likely a real change" : " · could be chance") : ""
                }`}
          </Typography>
        </Box>
      ) : (
        <Typography variant="caption" sx={{ color: CHART.inkMuted }}>
          {hint || "All time"}
        </Typography>
      )}
    </Paper>
  );
}

// ---------- Thin meter: rate or share (fill = accent, track = lighter step) ----------
function Meter({ value, max = 100 }) {
  return (
    <LinearProgress
      variant="determinate"
      value={Math.max(0, Math.min(100, (value / max) * 100))}
      sx={{ height: 6, borderRadius: 3, bgcolor: CHART.track, "& .MuiLinearProgress-bar": { bgcolor: CHART.accent, borderRadius: 3 } }}
    />
  );
}

// ---------- CSV export of the per-opportunity table ----------
function downloadCsv(rows, periodName) {
  const header = ["Opportunity", "Type", "Date", "Person in charge", "Registrations", "Recorded attendance", "Attended",
    "Attendance rate (%)", "95% range low (%)", "95% range high (%)", "Verified hours"];
  const quote = (v) => {
    const s = v === null || v === undefined ? "" : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [
    header,
    ...rows.map((r) => [r.title, typeLabel(r.type), r.date, r.personInCharge, r.registrations, r.recordedAttendance, r.attendees, r.attendanceRate ?? "", r.attendanceRateCI?.low ?? "", r.attendanceRateCI?.high ?? "", r.hours]),
  ].map((cols) => cols.map(quote).join(","));
  const blob = new Blob([lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `opportunity-statistics-${periodName}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

// ---------- R4: per-opportunity table ----------
const COLUMNS = [
  { key: "title", label: "Opportunity" },
  { key: "registrations", label: "Registered", numeric: true },
  { key: "recordedAttendance", label: "Recorded", numeric: true },
  { key: "attendees", label: "Attended", numeric: true },
  { key: "attendanceRate", label: "Attendance rate", numeric: true },
  { key: "hours", label: "Hours", numeric: true },
];

function OpportunityTable({ rows, periodKey }) {
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState({ key: "date", dir: "desc" });

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = rows.filter((r) => !q || `${r.title} ${typeLabel(r.type)} ${r.personInCharge}`.toLowerCase().includes(q));
    const val = (r) => (sort.key === "title" ? r.title.toLowerCase() : r[sort.key] ?? -1);
    return [...filtered].sort((a, b) => (val(a) < val(b) ? -1 : val(a) > val(b) ? 1 : 0) * (sort.dir === "asc" ? 1 : -1));
  }, [rows, search, sort]);

  const toggle = (key) =>
    setSort((s) => ({ key, dir: s.key === key && s.dir === "desc" ? "asc" : "desc" }));

  return (
    <Paper elevation={0} sx={{ ...card, display: "flex", flexDirection: "column" }}>
      <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 2, flexWrap: "wrap", mb: 2 }}>
        <Box>
          <Typography variant="h6" sx={{ fontWeight: 700 }}>
            Opportunities
          </Typography>
          <Typography variant="body2" sx={{ color: CHART.inkMuted }}>
            Attendance rate = attended ÷ recorded, once attendance is submitted
          </Typography>
        </Box>
        <Box sx={{ display: "flex", gap: 1.5, flexWrap: "wrap" }}>
          <SearchField value={search} onChange={setSearch} placeholder="Search opportunities" width={{ xs: "100%", sm: 220 }} />
          <Button
            variant="outlined"
            startIcon={<FileDownloadRoundedIcon />}
            disabled={rows.length === 0}
            onClick={() => downloadCsv(visible, periodKey)}
            sx={{ textTransform: "none", borderRadius: "12px", color: "#0B3D2E", borderColor: "#0B3D2E" }}
          >
            Export CSV
          </Button>
        </Box>
      </Box>

      {rows.length === 0 ? (
        <Typography sx={{ color: CHART.inkMuted, py: 3, textAlign: "center" }}>No approved opportunities in this period.</Typography>
      ) : (
        // Laptops: the list fills the card (at least 440px), so the card can match
        // Student engagement's height and show more rows instead of a gap
        <Box sx={{ overflowX: "auto", overflowY: "auto", maxHeight: { xs: 440, lg: "none" }, flex: { lg: "1 1 0" }, minHeight: { lg: 440 } }}>
          <Box component="table" sx={{ width: "100%", borderCollapse: "collapse", fontSize: 14, minWidth: 640 }}>
            <thead>
              <tr>
                {COLUMNS.map((c) => (
                  <Box
                    component="th"
                    key={c.key}
                    scope="col"
                    sx={{ textAlign: c.numeric ? "right" : "left", py: 1, px: 1, borderBottom: `1px solid ${CHART.grid}`, position: "sticky", top: 0, bgcolor: "#fff", zIndex: 1 }}
                  >
                    <TableSortLabel
                      active={sort.key === c.key}
                      direction={sort.key === c.key ? sort.dir : "desc"}
                      onClick={() => toggle(c.key)}
                      sx={{ fontWeight: 600, color: CHART.inkSecondary }}
                    >
                      {c.label}
                    </TableSortLabel>
                  </Box>
                ))}
              </tr>
            </thead>
            <tbody>
              {visible.map((r) => (
                <tr key={r.id}>
                  <Box component="td" sx={{ py: 1.25, px: 1, borderBottom: `1px solid ${CHART.grid}` }}>
                    <Box sx={{ display: "flex", gap: 1.25, alignItems: "center" }}>
                      <OpportunityTypeIcon type={r.type} fontSize="small" />
                      <Box sx={{ minWidth: 0 }}>
                        <Typography sx={{ fontWeight: 600, fontSize: 14 }}>{r.title}</Typography>
                        <Typography variant="caption" sx={{ color: CHART.inkMuted }}>
                          {formatDate(r.date)} · {typeLabel(r.type)} · {r.personInCharge}
                        </Typography>
                      </Box>
                    </Box>
                  </Box>
                  {["registrations", "recordedAttendance", "attendees"].map((k) => (
                    <Box component="td" key={k} sx={{ textAlign: "right", px: 1, borderBottom: `1px solid ${CHART.grid}`, fontVariantNumeric: "tabular-nums" }}>
                      {r[k]}
                      {k === "registrations" && r.capacity ? <Box component="span" sx={{ color: CHART.inkMuted }}> / {r.capacity}</Box> : null}
                    </Box>
                  ))}
                  <Box component="td" sx={{ px: 1, borderBottom: `1px solid ${CHART.grid}`, minWidth: 140 }}>
                    {r.attendanceRate === null ? (
                      <Typography variant="body2" sx={{ color: CHART.inkMuted, textAlign: "right" }}>
                        {hasStarted(r.date, "00:00") ? "Not submitted" : "Upcoming"}
                      </Typography>
                    ) : (
                      <Box>
                        <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                          <Box sx={{ flex: 1 }}>
                            <Meter value={r.attendanceRate} />
                          </Box>
                          <Typography variant="body2" sx={{ fontVariantNumeric: "tabular-nums", minWidth: 44, textAlign: "right" }}>
                            {fmt(r.attendanceRate)}%
                          </Typography>
                        </Box>
                        <Box sx={{ textAlign: "right", mt: 0.25 }}>
                          <Confidence ci={r.attendanceRateCI} records={r.recordedAttendance} />
                        </Box>
                      </Box>
                    )}
                  </Box>
                  <Box component="td" sx={{ textAlign: "right", px: 1, borderBottom: `1px solid ${CHART.grid}`, fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>
                    {fmt(r.hours)}
                  </Box>
                </tr>
              ))}
            </tbody>
          </Box>
        </Box>
      )}
    </Paper>
  );
}

// ---------- R5: student engagement ----------
const PROGRESS_ROWS = [
  { key: "none", label: "No hours yet" },
  { key: "under25", label: "Under 25%" },
  { key: "under25to50", label: "25 - 49%" },
  { key: "under50to100", label: "50 - 99%" },
  { key: "met", label: "Met requirement" },
];

function MetMeter({ label, met, total, required, ci }) {
  const exact = typeof met === "number" && typeof total === "number" && total > 0;
  return (
    <Box sx={{ mb: 1.5 }}>
      <Box sx={{ display: "flex", justifyContent: "space-between", mb: 0.5 }}>
        <Typography variant="body2" sx={{ color: CHART.inkSecondary }}>
          {label} <Box component="span" sx={{ color: CHART.inkMuted }}>({fmt(required)} h)</Box>
        </Typography>
        <Typography variant="body2" sx={{ fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>
          {exact ? `${met} of ${total}` : total === 0 ? "No students" : `${met} of ${total}`}
        </Typography>
      </Box>
      {exact ? <Meter value={(met / total) * 100} /> : <Box sx={{ height: 6, borderRadius: 3, bgcolor: CHART.track }} />}
      {exact && ci && (
        <Box sx={{ textAlign: "right", mt: 0.25 }}>
          <Confidence ci={ci} records={total} />
        </Box>
      )}
    </Box>
  );
}

function EngagementCard({ engagement, periodLabelText }) {
  const e = engagement;
  return (
    <ChartCard
      title="Student engagement"
      subtitle={`Includes hours credited by the office · groups under ${e.smallGroupThreshold} students show as "<5"`}
      table={
        <DataTable
          columns={[
            { key: "label", label: "Measure" },
            { key: "value", label: "Value", numeric: true },
          ]}
          rows={[
            { label: `Active students (${periodLabelText})`, value: fmt(e.activeStudents) },
            { label: "Average hours per active student", value: e.meanHoursPerActiveStudent ?? "Hidden (<5)" },
            { label: "Median hours per active student", value: e.medianHoursPerActiveStudent ?? "Hidden (<5)" },
            { label: "Median hours, 95% range", value: range(e.medianHoursCI, "") ?? "-" },
            ...PROGRESS_ROWS.map((r) => ({ label: `Progress: ${r.label}`, value: fmt(e.progress[r.key]) })),
            { label: "Standard students met requirement", value: `${fmt(e.metRequirement.standard)} of ${fmt(e.metRequirement.standardStudents)}` },
            { label: "Standard share, 95% range", value: range(e.metRequirement.standardShareCI) ?? "-" },
            { label: "Transfer students met requirement", value: `${fmt(e.metRequirement.transfer)} of ${fmt(e.metRequirement.transferStudents)}` },
            { label: "Transfer share, 95% range", value: range(e.metRequirement.transferShareCI) ?? "-" },
          ]}
        />
      }
    >
      <Box sx={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 1.5, mb: 2.5, "@media (max-width: 359.95px)": { gridTemplateColumns: "minmax(0, 1fr)" } }}>
        {[
          ["Active students", e.activeStudents],
          ["Average hours", e.meanHoursPerActiveStudent],
          ["Median hours", e.medianHoursPerActiveStudent],
        ].map(([label, value]) => (
          <Box key={label} sx={{ bgcolor: "#F3F8F6", borderRadius: "12px", p: 1.5, minWidth: 0,
          }}>
            <Typography variant="caption" sx={{ color: CHART.inkSecondary }}>
              {label}
            </Typography>
            {/* null = withheld for a group under 5, or no active students at all */}
            <Typography sx={{ fontSize: 22, fontWeight: 800 }}>
              {value === null ? (e.activeStudents === "<5" ? "<5" : "-") : fmt(value)}
            </Typography>
            {label === "Median hours" && e.medianHoursCI && (
              <Confidence ci={e.medianHoursCI} value={value} kind="hours" suffix=" h" wrap />
            )}
          </Box>
        ))}
      </Box>

      <Typography variant="body2" sx={{ fontWeight: 700, mb: 1 }}>
        Progress toward each student's requirement (all time)
      </Typography>
      <BarList rows={PROGRESS_ROWS.map((r) => ({ key: r.key, label: r.label, value: e.progress[r.key] }))} />

      <Typography variant="body2" sx={{ fontWeight: 700, mt: 2.5, mb: 1 }}>
        Met their requirement
      </Typography>
      <MetMeter label="Standard students" met={e.metRequirement.standard} total={e.metRequirement.standardStudents}
        required={e.requirements.standard} ci={e.metRequirement.standardShareCI} />
      <MetMeter label="Transfer students" met={e.metRequirement.transfer} total={e.metRequirement.transferStudents}
        required={e.requirements.transfer} ci={e.metRequirement.transferShareCI} />
    </ChartCard>
  );
}

// ---------- Needs attention (links to the other admin pages) ----------
// Graduation cohorts (G3): students per expected graduation term, how many met
// their requirement and how many are at risk. Counts of EVERY student in the
// group (not a sample), so no confidence range; groups under 5 show "<5" and
// hide their met / at-risk numbers. Each term links to Student Hours filtered.
function GraduationCard({ graduation }) {
  const navigate = useNavigate();
  const g = graduation;
  const open = (key) => navigate(`/admin/hours?grad=${key}`);
  const hidden = (c) => c.students === "<5";
  return (
    <ChartCard
      title="Graduating students"
      subtitle={'By expected graduation term · counts of everyone, groups under 5 show as "<5"'}
      table={
        <DataTable
          columns={[
            { key: "label", label: "Term" },
            { key: "students", label: "Students", numeric: true },
            { key: "met", label: "Met requirement", numeric: true },
            { key: "atRisk", label: "At risk", numeric: true },
          ]}
          rows={[
            ...g.cohorts.map((c) => ({ label: c.label, students: fmt(c.students), met: c.met ?? "Hidden (<5)", atRisk: c.atRisk ?? "Hidden (<5)" })),
            { label: "Not set", students: fmt(g.notSet), met: "-", atRisk: "-" },
            { label: "Term passed, not met", students: fmt(g.termPassed), met: "-", atRisk: "-" },
          ]}
        />
      }
    >
      {g.cohorts.length === 0 ? (
        <Typography variant="body2" sx={{ color: CHART.inkMuted }}>No students have set an upcoming graduation term yet.</Typography>
      ) : (
        g.cohorts.map((c) => (
          <Box key={c.key} component="button" type="button" onClick={() => open(c.key)}
            aria-label={`${c.label}: ${hidden(c) ? "fewer than 5 students" : `${c.met} of ${c.students} met the requirement, ${c.atRisk} at risk`}. Open on Student Hours.`}
            sx={{ all: "unset", display: "block", width: "100%", boxSizing: "border-box", cursor: "pointer", borderRadius: "10px", px: 1, py: 1, mx: -1,
              "&:hover, &:focus-visible": { bgcolor: "#F3F8F6" }, "&:focus-visible": { outline: `2px solid ${CHART.accent}` } }}>
            <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 1, mb: 0.75 }}>
              <Typography variant="body2" sx={{ fontWeight: 700, color: CHART.ink }}>{c.label}</Typography>
              <Typography variant="body2" sx={{ color: CHART.inkSecondary, fontVariantNumeric: "tabular-nums" }}>
                {hidden(c) ? "<5 students" : <><strong>{fmt(c.met)}</strong> of {fmt(c.students)} met</>}
              </Typography>
            </Box>
            {!hidden(c) && (
              <>
                {/* No bar when the met count is withheld ("<5"): an empty bar would read as 0 */}
                {typeof c.met === "number" && (
                  <LinearProgress variant="determinate" value={(c.met / c.students) * 100}
                    sx={{ height: 6, borderRadius: 3, bgcolor: CHART.track, "& .MuiLinearProgress-bar": { bgcolor: CHART.accent, borderRadius: 3 } }} />
                )}
                {c.atRisk !== 0 && (
                  <Typography variant="caption" sx={{ color: "#B91C1C", fontWeight: 600, display: "flex", alignItems: "center", gap: 0.5, mt: 0.5 }}>
                    <WarningAmberRoundedIcon sx={{ fontSize: 14 }} aria-hidden="true" /> {fmt(c.atRisk)} at risk
                  </Typography>
                )}
              </>
            )}
          </Box>
        ))
      )}
      <Typography variant="caption" sx={{ color: CHART.inkMuted, display: "block", mt: 1.5 }}>
        Not set: {fmt(g.notSet)} · Term passed, not met: {fmt(g.termPassed)} · At risk = needs more than {fmt(g.atRiskLimit)} h per
        semester left
      </Typography>
    </ChartCard>
  );
}

function NeedsAttention() {
  const navigate = useNavigate();
  const [items, setItems] = useState(null);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    setError("");
    Promise.all([
      api.get("/admin/accounts", { params: { status: "pending" } }),
      api.get("/admin/settings/required-hours"),
      api.get("/admin/opportunities"),
    ])
      .then(([accounts, hours, opps]) => {
        const all = opps.data.opportunities || [];
        const pending = all.filter((o) => o.Approval_Status === "Pending");
        setItems([
          { label: "Accounts waiting for approval", count: (accounts.data.accounts || []).length, route: "/admin/accounts" },
          { label: "Transfer requests to confirm", count: hours.data.students?.pending ?? 0, route: "/admin/users" },
          { label: "Opportunities waiting for review", count: pending.filter((o) => !hasStarted(o.Date, o.Start_Time)).length, route: "/admin/opportunities" },
          { label: "Expired (not reviewed in time)", count: pending.filter((o) => hasStarted(o.Date, o.Start_Time)).length, route: "/admin/opportunities" },
        ]);
      })
      .catch((err) => setError(getErrorMessage(err, "Failed to load what needs attention.")));
  }, []);

  useEffect(load, [load]);

  return (
    <Paper elevation={0} sx={card}>
      <Typography variant="h6" sx={{ fontWeight: 700, mb: 1.5 }}>
        Needs attention
      </Typography>
      {error ? (
        <LoadError message={error} onRetry={load} />
      ) : !items ? (
        <CircularProgress size={22} />
      ) : (
        <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr 1fr", sm: "repeat(4, 1fr)" }, gap: 1.5 }}>
          {items.map((it) => (
            <ButtonBase
              key={it.label}
              onClick={() => navigate(it.route)}
              aria-label={`${it.count} ${it.label}`}
              sx={{
                flexDirection: "column",
                alignItems: "flex-start",
                textAlign: "left",
                gap: 0.5,
                p: 2,
                borderRadius: "14px",
                bgcolor: it.count > 0 ? "#FFFBEB" : "#F3F8F6",
                border: "1px solid",
                borderColor: it.count > 0 ? "#FDE68A" : "transparent",
                transition: "transform 0.15s ease",
                "&:hover": { transform: "translateY(-2px)" },
                "&:focus-visible": { outline: "2px solid #A7F3D0" },
                "@media (prefers-reduced-motion: reduce)": { transition: "none", "&:hover": { transform: "none" } },
              }}
            >
              <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%" }}>
                <Typography sx={{ fontSize: 26, fontWeight: 800, color: it.count > 0 ? "#92400E" : CHART.inkMuted }}>{it.count}</Typography>
                <ChevronRightRoundedIcon fontSize="small" sx={{ color: CHART.inkMuted }} />
              </Box>
              <Typography variant="body2" sx={{ color: CHART.inkSecondary }}>
                {it.label}
              </Typography>
            </ButtonBase>
          ))}
        </Box>
      )}
    </Paper>
  );
}

// =============================================================================
export default function AdminStatistics() {
  const [period, setPeriod] = useState(""); // "" = server default (current semester)
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback((key) => {
    setLoading(true);
    setError("");
    api
      .get("/admin/statistics", { params: key ? { period: key } : {} })
      .then((res) => {
        setData(res.data);
        setPeriod(res.data.period.key);
      })
      .catch((err) => setError(getErrorMessage(err, "Failed to load the statistics.")))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => load(""), [load]);

  const t = data?.totals;
  const prev = data?.previous;
  const firstName = getSession().firstName;

  const filter = data && (
    <TextField
      select
      size="small"
      label="Period"
      value={period}
      onChange={(e) => load(e.target.value)}
      sx={{ minWidth: 180, "& .MuiOutlinedInput-root": { borderRadius: "12px" } }}
    >
      {data.periods.map((p) => (
        <MenuItem key={p.key} value={p.key}>
          {p.label}
        </MenuItem>
      ))}
    </TextField>
  );

  return (
    <AdminLayout
      active="dashboard"
      title="Dashboard"
      subtitle={firstName ? `Welcome, ${firstName}` : "Community service participation"}
      actions={filter}
    >
      {error && !data ? (
        <LoadError message={error} onRetry={() => load(period)} />
      ) : !data ? (
        <Box sx={{ display: "flex", justifyContent: "center", py: 8 }}>
          <CircularProgress />
        </Box>
      ) : (
        // Keep the old numbers (faded) while a new period loads
        <Box sx={{ opacity: loading ? 0.5 : 1, transition: "opacity 0.2s ease" }}>
          {error && <LoadError message={error} onRetry={() => load(period)} sx={{ mb: 2 }} />}

          {/* R2 + R3 figures */}
          <Box sx={{ display: "grid", gridTemplateColumns: { xs: "repeat(2, minmax(0, 1fr))", lg: "repeat(4, minmax(0, 1fr))" }, gap: 2, mb: 3,
            // One tile per row on the narrowest phones (under 360px)
            "@media (max-width: 359.95px)": { gridTemplateColumns: "minmax(0, 1fr)" } }}>
            <StatTile label="Registrations" value={t.registrations} previous={prev?.totals.registrations} previousLabel={prev?.label}
              hint={`${t.opportunities} opportunities`} />
            <StatTile label="Recorded attendees" value={t.attendees} previous={prev?.totals.attendees} previousLabel={prev?.label}
              hint={`${t.recordedAttendance} attendance records`} />
            <StatTile label="Verified hours" value={t.verifiedHours} previous={prev?.totals.verifiedHours} previousLabel={prev?.label} />
            <StatTile label="Attendance rate" value={t.attendanceRate} suffix="%" isRate
              ci={t.attendanceRateCI} records={t.recordedAttendance} change={prev?.rateChange}
              previous={prev?.totals.attendanceRate} previousLabel={prev?.label}
              hint={`${t.opportunitiesWithAttendance} of ${t.opportunities} opportunities submitted`} />
          </Box>
          <Typography variant="caption" sx={{ display: "block", color: CHART.inkMuted, mt: -2, mb: 3 }}>
            {data.period.label}: {t.opportunities} approved opportunities, {t.opportunitiesWithAttendance} with attendance submitted
            {t.cancelled ? `, ${t.cancelled} cancelled (not counted)` : ""}. Attendance rate = all attended ÷ all recorded.
          </Typography>
          <Accordion disableGutters elevation={0} sx={{ mb: 3, borderRadius: "14px !important", bgcolor: "#F3F8F6", "&:before": { display: "none" } }}>
            <AccordionSummary expandIcon={<ExpandMoreRoundedIcon />}>
              <Typography variant="body2" sx={{ fontWeight: 600 }}>How sure are these numbers?</Typography>
            </AccordionSummary>
            <AccordionDetails sx={{ pt: 0 }}>
              <Typography variant="body2" sx={{ color: CHART.inkSecondary }}>
                Counts and hours are exact. Rates are different: they predict how reliably students show up, and a
                rate from only a few students is shaky. If 12 of 12 attended, the rate is 100%, but with another 12
                similar students it could easily have been 80%. So each rate says how sure it is: High confidence,
                Moderate confidence, or Low confidence (flagged in amber) - judge Low ones by the people behind them,
                not the percentage. A change since last semester says "likely a real change" only when it is too big
                to be chance; otherwise "could be chance". Hover a label to see the exact range.
              </Typography>
              <Typography variant="caption" sx={{ color: CHART.inkMuted, display: "block", mt: 1 }}>
                Details: each label comes from a 95% confidence interval - High when it spans 10 points or less,
                Moderate up to 25, Low above that (for hours, as a share of the value). Methods: Wilson score interval
                for rates; bootstrap over students for the overall rate (the same students attend many events) and the
                median; Newcombe's method for the change. Groups under 5 students get no label. Exact ranges are in
                the Table views and the CSV export.
              </Typography>
            </AccordionDetails>
          </Accordion>

          {/* Charts (minmax(0, ...) lets columns shrink on phones instead of being
              stretched by their widest content) */}
          <Box sx={{ display: "grid", gridTemplateColumns: { xs: "minmax(0, 1fr)", lg: "minmax(0, 2fr) minmax(0, 1fr)" }, gap: 3, mb: 3 }}>
            <ChartCard
              title="Verified hours over time"
              subtitle={data.trend.unit === "week" ? `Per week, ${data.period.label}` : "Per month, all time"}
              table={
                <DataTable
                  columns={[
                    { key: "start", label: data.trend.unit === "week" ? "Week of" : "Month", render: (r) => periodLabel(r.start, data.trend.unit) },
                    { key: "hours", label: "Verified hours", numeric: true, render: (r) => fmt(r.hours) },
                    { key: "attendees", label: "Attended", numeric: true },
                  ]}
                  rows={data.trend.points}
                />
              }
            >
              <AreaTrend points={data.trend.points} unit={data.trend.unit} />
            </ChartCard>

            <ChartCard
              title="Hours by type"
              subtitle="Verified hours, largest first"
              table={
                <DataTable
                  columns={[
                    { key: "type", label: "Type", render: (r) => typeLabel(r.type) },
                    { key: "opportunities", label: "Opportunities", numeric: true },
                    { key: "attendees", label: "Attended", numeric: true },
                    { key: "hours", label: "Hours", numeric: true, render: (r) => fmt(r.hours) },
                    { key: "attendanceRate", label: "Rate", numeric: true, render: (r) => (r.attendanceRate === null ? "-" : `${fmt(r.attendanceRate)}%`) },
                    { key: "confidence", label: "Confidence", render: (r) => (r.attendanceRateCI ? LEVELS[confidenceOf(r.attendanceRateCI)].label : "-") },
                    { key: "ci", label: "95% range", numeric: true, render: (r) => range(r.attendanceRateCI) ?? "-" },
                  ]}
                  rows={data.byType}
                />
              }
            >
              {data.byType.length === 0 ? (
                <Typography sx={{ color: CHART.inkMuted, py: 4, textAlign: "center" }}>No opportunities in this period.</Typography>
              ) : (
                <BarList
                  unit="h"
                  rows={data.byType.map((r) => ({
                    key: r.type,
                    label: typeLabel(r.type),
                    value: r.hours,
                    detail: `${r.attendees} attended${
                      r.attendanceRate === null
                        ? ""
                        : `, ${fmt(r.attendanceRate)}% rate - ${LEVELS[confidenceOf(r.attendanceRateCI)]?.label?.toLowerCase() ?? ""} (${range(r.attendanceRateCI)})`
                    }`,
                  }))}
                />
              )}
            </ChartCard>
          </Box>

          {/* R4 table + needs attention (left) | R5 engagement (right) */}
          {/* Laptops: a 2x2 grid - Opportunities | Student engagement, then
              Needs attention | Graduating students. Each row is as tall as its
              taller card, so the cards line up at the top AND bottom (each card
              fills its cell). Phones: one column in the order written here. */}
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: { xs: "minmax(0, 1fr)", lg: "minmax(0, 2fr) minmax(0, 1fr)" },
              gap: 3,
              "& > *": { minWidth: 0, display: "flex", flexDirection: "column", "& > *": { flex: 1 } },
            }}
          >
            {/* The wide opportunity table scrolls sideways inside its own card */}
            <Box sx={{ gridColumn: { lg: 1 }, gridRow: { lg: 1 } }}>
              <OpportunityTable rows={data.opportunities} periodKey={data.period.key} />
            </Box>
            <Box sx={{ gridColumn: { lg: 1 }, gridRow: { lg: 2 } }}>
              <NeedsAttention />
            </Box>
            <Box sx={{ gridColumn: { lg: 2 }, gridRow: { lg: 1 } }}>
              <EngagementCard engagement={data.engagement} periodLabelText={data.period.label} />
            </Box>
            {data.graduation && (
              <Box sx={{ gridColumn: { lg: 2 }, gridRow: { lg: 2 } }}>
                <GraduationCard graduation={data.graduation} />
              </Box>
            )}
          </Box>
        </Box>
      )}
    </AdminLayout>
  );
}
