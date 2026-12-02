// =============================================================================
// Student Hours - /admin/hours (admins only)
// -----------------------------------------------------------------------------
// Each student's completed service hours against THEIR requirement (standard,
// or transfer once confirmed), for graduation clearance. Search, filter by
// status and student type, sort, and export the list as a CSV clearance report.
// Clicking a student opens their full record (every registration, its outcome
// and hours) with its own CSV export. /admin/hours?student=ID opens a record
// directly (the Users page links here).
//
// Graduation term (G3): filter by expected graduation term (or "Not set" /
// "Term passed, not met"); chips for At risk (hours needed per remaining
// semester above the Settings limit), Term passed and Moved here (changed into
// this term in the last 60 days); with one term selected, a "Moved away" panel
// lists students who left it recently. The clearance CSV gets a title row,
// the generated date and these columns. In a student's record admins can
// correct the term (past terms allowed) and see every change.
//
// Credited hours (V1): in a student's record admins can credit hours earned
// outside the portal (with a note and a confirmation) or remove a credit with
// a reason (components/admin/CreditedHoursSection.jsx). Credits are part of the
// hours total; the list marks students who have some.
//
// Individual records are for admins only; the Dashboard stays grouped.
// API: GET /api/admin/students/hours, GET /api/admin/students/:id/hours,
//      PUT /api/admin/students/:id/grad-term,
//      POST /api/admin/students/:id/hour-credits, PATCH /api/admin/hour-credits/:id/remove
// =============================================================================

import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Box,
  Paper,
  Typography,
  Button,
  Chip,
  Drawer,
  IconButton,
  LinearProgress,
  CircularProgress,
  TextField,
  MenuItem,
  TableSortLabel,
  ToggleButtonGroup,
  ToggleButton,
  Tooltip,
  Alert,
} from "@mui/material";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import FileDownloadRoundedIcon from "@mui/icons-material/FileDownloadRounded";
import CheckCircleRoundedIcon from "@mui/icons-material/CheckCircleRounded";
import WarningAmberRoundedIcon from "@mui/icons-material/WarningAmberRounded";

import api, { getErrorMessage } from "../../api/axios";
import AdminLayout from "../../components/admin/AdminLayout";
import LoadError from "../../components/LoadError";
import SearchField from "../../components/SearchField";
import GradTermSelect from "../../components/GradTermSelect";
import CreditedHoursSection from "../../components/admin/CreditedHoursSection";
import { useFeedback } from "../../components/Feedback";
import { CHART, fmt } from "../../components/charts/ChartCard";
import { typeLabel } from "../../utils/opportunityTypes";
import { formatDate, formatTimestamp, campusDateOf, todayOnCampus } from "../../utils/dates";
import { downloadCsv } from "../../utils/csv";

// ---------- Graduation term helpers (G3) ----------
// Sort position of a term: Spring before Fall, by year; "not set" last
const termOrder = (term) => (term ? term.year * 2 + (term.season === "Fall" ? 1 : 0) : Infinity);
// Admins may correct to any term from 4 years back to 6 years ahead
const ADMIN_TERM_OPTIONS = (() => {
  const year = Number(todayOnCampus().slice(0, 4));
  const out = [];
  for (let y = year - 4; y <= year + 6; y++) {
    for (const season of ["Spring", "Fall"]) out.push({ season, year: y, label: `${season} ${y}` });
  }
  return out;
})();
const day = (timestamp) => formatDate(campusDateOf(timestamp));

// At risk / Term passed / Moved here chips for one student
function GradChips({ s, atRiskLimit }) {
  return (
    <>
      {s.atRisk && (
        <Tooltip title={`Needs ${fmt(s.perSemester)} h per semester over ${s.semestersLeft} semester${s.semestersLeft === 1 ? "" : "s"} - more than the ${fmt(atRiskLimit)} h limit`}>
          <Chip size="small" icon={<WarningAmberRoundedIcon sx={{ fontSize: 16, color: "inherit !important" }} />} label="At risk"
            sx={{ fontWeight: 600, bgcolor: "#FEE2E2", color: "#B91C1C" }} />
        </Tooltip>
      )}
      {s.termPassed && (
        <Tooltip title="The expected graduation term has ended and the requirement is not met">
          <Chip size="small" label="Term passed" sx={{ fontWeight: 600, bgcolor: "#FEF3C7", color: "#92400E" }} />
        </Tooltip>
      )}
      {s.movedIn && (
        <Tooltip title={`Changed from ${s.movedIn.from.label} on ${day(s.movedIn.changedAt)} by ${s.movedIn.byStudent ? "the student" : "an admin"}`}>
          <Chip size="small" label={`Moved here from ${s.movedIn.from.label}`} sx={{ fontWeight: 600, bgcolor: "#E0F2FE", color: "#075985" }} />
        </Tooltip>
      )}
    </>
  );
}

const STATUS = {
  met: { label: "Met requirement", sx: { bgcolor: "#DCFCE7", color: "#166534" }, icon: true },
  in_progress: { label: "In progress", sx: { bgcolor: "#F3F4F6", color: "#374151" } },
  none: { label: "No hours yet", sx: { bgcolor: "#FEF3C7", color: "#92400E" } },
};
const OUTCOME = {
  attended: { label: "Attended", sx: { bgcolor: "#DCFCE7", color: "#166534" } },
  missed: { label: "Missed", sx: { bgcolor: "#FEE2E2", color: "#B91C1C" } },
  cancelled: { label: "Cancelled", sx: { bgcolor: "#E5E7EB", color: "#374151" } },
  awaiting: { label: "Awaiting attendance", sx: { bgcolor: "#FEF3C7", color: "#92400E" } },
  upcoming: { label: "Upcoming", sx: { bgcolor: "#E0F2FE", color: "#075985" } },
};
const TRANSFER = { none: "Standard", pending: "Standard (transfer waiting)", confirmed: "Transfer" };

const StatusChip = ({ status }) => {
  const s = STATUS[status];
  return (
    <Chip
      size="small"
      label={s.label}
      icon={s.icon ? <CheckCircleRoundedIcon sx={{ fontSize: 16, color: "inherit !important" }} /> : undefined}
      sx={{ fontWeight: 600, ...s.sx }}
    />
  );
};

const Meter = ({ percent }) => (
  <LinearProgress
    variant="determinate"
    value={Math.min(100, percent)}
    sx={{ height: 6, borderRadius: 3, bgcolor: CHART.track, "& .MuiLinearProgress-bar": { bgcolor: CHART.accent, borderRadius: 3 } }}
  />
);

const COLUMNS = [
  { key: "lastName", label: "Student" },
  { key: "transferStatus", label: "Type" },
  { key: "gradTerm", label: "Graduation" },
  { key: "hours", label: "Hours", numeric: true },
  { key: "percent", label: "Progress", numeric: true },
  { key: "status", label: "Status" },
  { key: "lastServed", label: "Last served" },
];

const cell = { py: 1.25, px: 1, borderBottom: `1px solid ${CHART.grid}` };

// ---------- One student's full record (side panel) ----------
// Graduation section of the record: term, semesters left, admin correction, history
function GraduationSection({ data, userId, onSaved }) {
  const feedback = useFeedback();
  const s = data.student;
  const saved = s.gradTerm ? { season: s.gradTerm.season, year: s.gradTerm.year } : null;
  const [value, setValue] = useState(saved);
  const [saving, setSaving] = useState(false);
  const changed = (value?.season ?? null) !== (saved?.season ?? null) || (value?.year ?? null) !== (saved?.year ?? null);

  const save = async () => {
    setSaving(true);
    try {
      const res = await api.put(`/admin/students/${userId}/grad-term`, value || { season: null, year: null });
      feedback.success(res.data.message);
      onSaved();
    } catch (err) {
      feedback.error(getErrorMessage(err, "Failed to save the graduation term."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Paper elevation={0} sx={{ border: `1px solid ${CHART.grid}`, borderRadius: "14px", p: 2, mb: 2 }}>
      <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 1, flexWrap: "wrap", mb: 1 }}>
        <Typography sx={{ fontWeight: 700 }}>Expected graduation</Typography>
        <Box sx={{ display: "flex", gap: 0.75, flexWrap: "wrap" }}>
          <GradChips s={s} atRiskLimit={data.atRiskLimit} />
        </Box>
      </Box>
      <Typography variant="body2" sx={{ color: CHART.inkSecondary, mb: 1.5 }}>
        {!s.gradTerm
          ? "Not set by the student yet."
          : s.termPassed
          ? `${s.gradTerm.label} has ended; ${fmt(s.remaining)} hours still needed.`
          : s.remaining === 0
          ? `${s.gradTerm.label} · requirement met.`
          : `${s.gradTerm.label} · ${s.semestersLeft} semester${s.semestersLeft === 1 ? "" : "s"} left (Spring/Fall, including this one) · needs ${fmt(s.perSemester)} h per semester (limit ${fmt(data.atRiskLimit)} h).`}
      </Typography>

      {/* Admin correction: any term from 4 years back (logged as an admin change) */}
      <Box sx={{ display: "flex", gap: 1.5, alignItems: "flex-start", flexWrap: "wrap" }}>
        <GradTermSelect size="small" label="Correct the term" options={ADMIN_TERM_OPTIONS} value={value} onChange={setValue} sx={{ flex: "1 1 180px" }} />
        {changed && (
          <Button variant="contained" onClick={save} disabled={saving}
            sx={{ textTransform: "none", bgcolor: "#0B3D2E", borderRadius: "10px", "&:hover": { bgcolor: "#0d4d38" } }}>
            {saving ? "Saving..." : "Save"}
          </Button>
        )}
      </Box>

      {data.gradTermHistory.length > 0 && (
        <Box sx={{ mt: 1.5 }}>
          <Typography variant="caption" sx={{ color: CHART.inkMuted, fontWeight: 600 }}>Changes</Typography>
          {data.gradTermHistory.map((h, i) => (
            <Typography key={i} variant="caption" sx={{ display: "block", color: CHART.inkSecondary }}>
              {h.from ? `${h.from.label} → ` : "Set to "}
              {h.to ? h.to.label : "not set"} · {h.changedByRole === "admin" ? `by ${h.changedBy} (admin)` : "by the student"} · {formatTimestamp(h.changedAt)}
            </Typography>
          ))}
        </Box>
      )}
    </Paper>
  );
}

function StudentRecord({ userId, onClose, onChanged }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    setError("");
    setData(null);
    api
      .get(`/admin/students/${userId}/hours`)
      .then((res) => setData(res.data))
      .catch((err) => setError(getErrorMessage(err, "Failed to load the student's record.")));
  }, [userId]);

  useEffect(load, [load]);

  const s = data?.student;
  const exportRecord = () =>
    downloadCsv(
      `service-hours-${s.lastName}-${s.firstName}-${todayOnCampus()}.csv`.replace(/\s+/g, "-"),
      ["Date", "Opportunity", "Type", "Person in charge", "Outcome", "Hours earned"],
      [
        ...data.records.map((r) => [r.date, r.title, typeLabel(r.type), r.personInCharge, OUTCOME[r.outcome].label, r.hoursEarned]),
        // Verified hours credited by the office (removed ones show 0 and why)
        ...(data.credits || []).map((c) => [
          c.earnedOn,
          `Credited hours: ${c.note}`,
          "Credited by the office",
          c.addedBy || "",
          c.removed ? `Removed: ${c.removalReason}` : "Credited",
          c.removed ? 0 : c.hours,
        ]),
        [],
        ["Total hours", "", "", "", "", s.hours],
        ["Requirement", "", "", "", "", s.requiredHours],
        ["Status", "", "", "", "", STATUS[s.status].label],
        ["Expected graduation", "", "", "", "", s.gradTerm ? s.gradTerm.label : "Not set"],
        ...(s.atRisk ? [["At risk", "", "", "", "", `needs ${s.perSemester} h per semester`]] : []),
        ...(s.termPassed ? [["Term passed", "", "", "", "", "requirement not met"]] : []),
      ]
    );

  return (
    <Box sx={{ width: { xs: "100vw", sm: 560 }, p: 3, boxSizing: "border-box" }} role="region" aria-label="Student record">
      <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", mb: 2 }}>
        <Box>
          <Typography variant="h6" sx={{ fontWeight: 800 }}>
            {s ? `${s.firstName} ${s.lastName}` : "Student record"}
          </Typography>
          {s && (
            <Typography variant="body2" sx={{ color: CHART.inkMuted }}>
              {s.email} · {TRANSFER[s.transferStatus]}
            </Typography>
          )}
        </Box>
        <IconButton onClick={onClose} aria-label="Close record">
          <CloseRoundedIcon />
        </IconButton>
      </Box>

      {error ? (
        <LoadError message={error} onRetry={load} />
      ) : !data ? (
        <CircularProgress size={24} />
      ) : (
        <>
          <Paper elevation={0} sx={{ bgcolor: "#F3F8F6", borderRadius: "14px", p: 2, mb: 2 }}>
            <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mb: 1 }}>
              <Typography sx={{ fontSize: 26, fontWeight: 800 }}>
                {fmt(s.hours)} <Box component="span" sx={{ fontSize: 16, color: CHART.inkMuted, fontWeight: 600 }}>of {fmt(s.requiredHours)} hours</Box>
              </Typography>
              <StatusChip status={s.status} />
            </Box>
            <Meter percent={s.percent} />
            <Typography variant="caption" sx={{ color: CHART.inkMuted, display: "block", mt: 1 }}>
              {fmt(s.percent)}% of the requirement · {data.creditedTotal > 0 ? "opportunity and credited hours" : "recorded hours"} below add up to {fmt(data.recordedTotal)}
              {data.recordedTotal === s.hours ? " (matches the total)" : " (does not match - re-save attendance)"}
            </Typography>
          </Paper>

          <GraduationSection
            key={s.gradTerm?.key || "none"}
            data={data}
            userId={userId}
            onSaved={() => {
              load();
              onChanged();
            }}
          />

          <CreditedHoursSection
            data={data}
            userId={userId}
            onSaved={() => {
              load();
              onChanged();
            }}
          />

          <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mb: 1 }}>
            <Typography sx={{ fontWeight: 700 }}>Opportunities ({data.records.length})</Typography>
            <Button size="small" startIcon={<FileDownloadRoundedIcon />} onClick={exportRecord} sx={{ textTransform: "none", color: "#0B3D2E" }}>
              Export record
            </Button>
          </Box>
          {data.records.length === 0 ? (
            <Typography variant="body2" sx={{ color: CHART.inkMuted }}>
              This student hasn't registered for any opportunities yet.
            </Typography>
          ) : (
            data.records.map((r) => (
              <Box key={r.opportunityId} sx={{ display: "flex", justifyContent: "space-between", gap: 2, py: 1.25, borderBottom: `1px solid ${CHART.grid}` }}>
                <Box sx={{ minWidth: 0 }}>
                  <Typography sx={{ fontWeight: 600, fontSize: 14 }}>{r.title}</Typography>
                  <Typography variant="caption" sx={{ color: CHART.inkMuted }}>
                    {formatDate(r.date)} · {typeLabel(r.type)} · {r.personInCharge}
                  </Typography>
                </Box>
                <Box sx={{ textAlign: "right", flexShrink: 0 }}>
                  <Chip size="small" label={OUTCOME[r.outcome].label} sx={{ fontWeight: 600, ...OUTCOME[r.outcome].sx }} />
                  <Typography variant="body2" sx={{ fontWeight: 700, mt: 0.5, fontVariantNumeric: "tabular-nums" }}>
                    {r.outcome === "attended" ? `${fmt(r.hoursEarned)} h` : "-"}
                  </Typography>
                </Box>
              </Box>
            ))
          )}
        </>
      )}
    </Box>
  );
}

// =============================================================================
export default function AdminStudentHours() {
  const [params, setParams] = useSearchParams();
  const openId = params.get("student");

  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  // "all" | a term key ("spring-2027") | "none" (not set) | "passed" (term passed, not met)
  // (the Dashboard's graduation card links here with ?grad=spring-2027)
  const [gradFilter, setGradFilter] = useState(() => params.get("grad") || "all");
  const [sort, setSort] = useState({ key: "lastName", dir: "asc" });

  const load = useCallback(() => {
    setError("");
    api
      .get("/admin/students/hours")
      .then((res) => setData(res.data))
      .catch((err) => setError(getErrorMessage(err, "Failed to load student hours.")));
  }, []);

  useEffect(load, [load]);

  const visible = useMemo(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    const matchesGrad = (s) =>
      gradFilter === "all" ||
      (gradFilter === "none" ? !s.gradTerm : gradFilter === "passed" ? s.termPassed : s.gradTerm?.key === gradFilter);
    const list = data.students.filter(
      (s) =>
        (!q || `${s.firstName} ${s.lastName} ${s.email}`.toLowerCase().includes(q)) &&
        (statusFilter === "all" || (statusFilter === "at_risk" ? s.atRisk : s.status === statusFilter)) &&
        (typeFilter === "all" || (typeFilter === "transfer" ? s.transferStatus === "confirmed" : s.transferStatus !== "confirmed")) &&
        matchesGrad(s)
    );
    const val = (s) =>
      sort.key === "lastName" ? `${s.lastName} ${s.firstName}`.toLowerCase() : sort.key === "gradTerm" ? termOrder(s.gradTerm) : s[sort.key] ?? "";
    return [...list].sort((a, b) => (val(a) < val(b) ? -1 : val(a) > val(b) ? 1 : 0) * (sort.dir === "asc" ? 1 : -1));
  }, [data, search, statusFilter, typeFilter, gradFilter, sort]);

  const counts = useMemo(() => {
    const c = { all: 0, met: 0, in_progress: 0, none: 0, at_risk: 0 };
    (data?.students || []).forEach((s) => {
      c.all += 1;
      c[s.status] += 1;
      if (s.atRisk) c.at_risk += 1;
    });
    return c;
  }, [data]);

  // Graduation filter choices: every term students picked (earliest first), with counts
  const gradOptions = useMemo(() => {
    const terms = new Map();
    let notSet = 0;
    let passed = 0;
    (data?.students || []).forEach((s) => {
      if (!s.gradTerm) notSet += 1;
      else terms.set(s.gradTerm.key, { ...s.gradTerm, count: (terms.get(s.gradTerm.key)?.count || 0) + 1 });
      if (s.termPassed) passed += 1;
    });
    return { terms: [...terms.values()].sort((a, b) => termOrder(a) - termOrder(b)), notSet, passed };
  }, [data]);
  const selectedTerm = gradOptions.terms.find((t) => t.key === gradFilter) || null;

  // With one term selected: students who moved OUT of it recently (latest move
  // per student, and they are not back in it now)
  const movedAway = useMemo(() => {
    if (!data || !selectedTerm) return [];
    const seen = new Set();
    const current = new Map(data.students.map((s) => [s.userId, s]));
    return data.recentMoves.filter((m) => {
      if (seen.has(m.userId)) return false;
      seen.add(m.userId);
      return m.from?.key === selectedTerm.key && current.get(m.userId)?.gradTerm?.key !== selectedTerm.key;
    });
  }, [data, selectedTerm]);

  const toggleSort = (key) => setSort((s) => ({ key, dir: s.key === key && s.dir === "asc" ? "desc" : "asc" }));
  const openStudent = (id) => setParams(id ? { student: String(id) } : {});

  // Clearance report: a title row naming the graduation term (or filter), when
  // it was generated, the students shown, and who moved away from the term
  const gradFilterLabel =
    gradFilter === "all" ? "All students" : gradFilter === "none" ? "Graduation term not set" : gradFilter === "passed" ? "Graduation term passed, requirement not met" : `Graduating ${selectedTerm?.label}`;
  const exportReport = () =>
    downloadCsv(
      `graduation-clearance-${selectedTerm ? selectedTerm.key + "-" : ""}${todayOnCampus()}.csv`,
      ["Last name", "First name", "Email", "Type", "Expected graduation", "Requirement (hours)", "Completed hours", "Of which credited by the office", "Progress (%)", "Status",
        "Semesters left", "Hours needed per semester", "At risk", "Term passed", "Moved here from", "Attended", "Missed", "Last served", "Account"],
      visible.map((s) => [
        s.lastName, s.firstName, s.email, TRANSFER[s.transferStatus], s.gradTerm?.label || "Not set", s.requiredHours, s.hours, s.creditedHours, s.percent,
        STATUS[s.status].label, s.semestersLeft ?? "", s.perSemester ?? "", s.atRisk ? "Yes" : "", s.termPassed ? "Yes" : "",
        s.movedIn ? `${s.movedIn.from.label} (${day(s.movedIn.changedAt)})` : "", s.attended, s.missed, s.lastServed || "", s.accountStatus,
      ]),
      {
        before: [
          [`Graduation clearance - ${gradFilterLabel}`],
          [`Generated ${formatTimestamp(new Date().toISOString())} - ${visible.length} student${visible.length === 1 ? "" : "s"} - at-risk limit ${data.atRiskLimit} h per semester`],
        ],
        after: movedAway.length
          ? [[], [`Moved away from ${selectedTerm.label} in the last ${data.recentMoveDays} days`], ["Last name", "First name", "Now graduating", "Changed on"],
              ...movedAway.map((m) => [m.lastName, m.firstName, m.to?.label || "Not set", day(m.changedAt)])]
          : [],
      }
    );

  return (
    <AdminLayout fill active="hours" title="Student Hours" subtitle="Each student's completed service hours for graduation clearance">
      <Paper
        elevation={0}
        sx={{ p: 3, borderRadius: "20px", boxShadow: "0 1px 2px rgba(11,61,46,0.06)", flex: { md: 1 }, minHeight: { md: 0 }, display: "flex", flexDirection: "column" }}
      >
        {error ? (
          <LoadError message={error} onRetry={load} />
        ) : !data ? (
          <CircularProgress size={28} />
        ) : (
          <>
            {/* Filters (one row, above the table they scope) */}
            <Box sx={{ display: "flex", gap: 1.5, flexWrap: "wrap", alignItems: "center", mb: 2 }}>
              <SearchField value={search} onChange={setSearch} placeholder="Search name or email" width={240} />
              <ToggleButtonGroup size="small" exclusive value={statusFilter} onChange={(e, v) => v && setStatusFilter(v)} aria-label="Status"
                sx={{ maxWidth: "100%", overflowX: "auto", "& .MuiToggleButton-root": { textTransform: "none", px: 1.5, whiteSpace: "nowrap", flexShrink: 0 } }}>
                <ToggleButton value="all">All ({counts.all})</ToggleButton>
                <ToggleButton value="met">Met ({counts.met})</ToggleButton>
                <ToggleButton value="in_progress">In progress ({counts.in_progress})</ToggleButton>
                <ToggleButton value="none">No hours ({counts.none})</ToggleButton>
                <ToggleButton value="at_risk" sx={{ "&.Mui-selected": { color: "#B91C1C" } }}>At risk ({counts.at_risk})</ToggleButton>
              </ToggleButtonGroup>
              <TextField select size="small" label="Graduation" value={gradFilter} onChange={(e) => setGradFilter(e.target.value)} sx={{ minWidth: 170 }}>
                <MenuItem value="all">All terms</MenuItem>
                {gradOptions.terms.map((t) => (
                  <MenuItem key={t.key} value={t.key}>{t.label} ({t.count})</MenuItem>
                ))}
                <MenuItem value="none">Not set ({gradOptions.notSet})</MenuItem>
                <MenuItem value="passed">Term passed, not met ({gradOptions.passed})</MenuItem>
              </TextField>
              <TextField select size="small" label="Type" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} sx={{ minWidth: 150 }}>
                <MenuItem value="all">All students</MenuItem>
                <MenuItem value="standard">Standard ({data.requirements.standard} h)</MenuItem>
                <MenuItem value="transfer">Transfer ({data.requirements.transfer} h)</MenuItem>
              </TextField>
              <Box sx={{ flex: 1 }} />
              <Button variant="outlined" startIcon={<FileDownloadRoundedIcon />} onClick={exportReport} disabled={visible.length === 0}
                sx={{ textTransform: "none", borderRadius: "12px", color: "#0B3D2E", borderColor: "#0B3D2E" }}>
                Export clearance report
              </Button>
            </Box>

            {/* One term selected: who left it recently (so an earlier export isn't trusted blindly) */}
            {movedAway.length > 0 && (
              <Alert severity="info" sx={{ mb: 2, borderRadius: "12px", flexShrink: 0 }}>
                <strong>Moved away from {selectedTerm.label}</strong> in the last {data.recentMoveDays} days:{" "}
                {movedAway.map((m, i) => (
                  <span key={m.userId}>
                    {i > 0 && "; "}
                    <Box component="button" type="button" onClick={() => openStudent(m.userId)}
                      sx={{ all: "unset", cursor: "pointer", fontWeight: 600, textDecoration: "underline", "&:focus-visible": { outline: "2px solid currentColor" } }}>
                      {m.firstName} {m.lastName}
                    </Box>{" "}
                    (now {m.to?.label || "not set"}, {day(m.changedAt)})
                  </span>
                ))}
              </Alert>
            )}

            {/* Table: header stays put, rows scroll */}
            <Box sx={{ flex: { md: 1 }, minHeight: { md: 0 }, overflow: "auto", maxHeight: { xs: 520, md: "none" } }}>
              <Box component="table" sx={{ width: "100%", borderCollapse: "collapse", fontSize: 14, minWidth: 860 }}>
                <thead>
                  <tr>
                    {COLUMNS.map((c) => (
                      <Box component="th" key={c.key} scope="col"
                        sx={{ ...cell, textAlign: c.numeric ? "right" : "left", position: "sticky", top: 0, bgcolor: "#fff", zIndex: 1 }}>
                        <TableSortLabel active={sort.key === c.key} direction={sort.key === c.key ? sort.dir : "asc"} onClick={() => toggleSort(c.key)}
                          sx={{ fontWeight: 600, color: CHART.inkSecondary }}>
                          {c.label}
                        </TableSortLabel>
                      </Box>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {visible.map((s) => (
                    <Box
                      component="tr"
                      key={s.userId}
                      tabIndex={0}
                      onClick={() => openStudent(s.userId)}
                      onKeyDown={(e) => e.key === "Enter" && openStudent(s.userId)}
                      aria-label={`${s.firstName} ${s.lastName}: ${fmt(s.hours)} of ${fmt(s.requiredHours)} hours. Open record.`}
                      sx={{ cursor: "pointer", "&:hover, &:focus-visible": { bgcolor: "#F3F8F6", outline: "none" } }}
                    >
                      <Box component="td" sx={cell}>
                        <Typography sx={{ fontWeight: 600, fontSize: 14 }}>{s.firstName} {s.lastName}</Typography>
                        <Typography variant="caption" sx={{ color: CHART.inkMuted }}>
                          {s.email}{s.accountStatus !== "approved" ? ` · account ${s.accountStatus}` : ""}
                        </Typography>
                      </Box>
                      <Box component="td" sx={{ ...cell, color: CHART.inkSecondary }}>{TRANSFER[s.transferStatus]}</Box>
                      <Box component="td" sx={{ ...cell, minWidth: 140 }}>
                        <Typography variant="body2" sx={{ color: s.gradTerm ? CHART.ink : CHART.inkMuted }}>
                          {s.gradTerm ? s.gradTerm.label : "Not set"}
                        </Typography>
                        <Box sx={{ display: "flex", gap: 0.5, flexWrap: "wrap", mt: s.atRisk || s.termPassed || s.movedIn ? 0.5 : 0 }}>
                          <GradChips s={s} atRiskLimit={data.atRiskLimit} />
                        </Box>
                      </Box>
                      <Box component="td" sx={{ ...cell, textAlign: "right", fontVariantNumeric: "tabular-nums" }}>
                        <strong>{fmt(s.hours)}</strong> <Box component="span" sx={{ color: CHART.inkMuted }}>/ {fmt(s.requiredHours)}</Box>
                        {s.creditedHours > 0 && (
                          <Typography variant="caption" sx={{ display: "block", color: CHART.inkMuted }}>
                            incl. {fmt(s.creditedHours)} credited
                          </Typography>
                        )}
                      </Box>
                      <Box component="td" sx={{ ...cell, minWidth: 150 }}>
                        <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                          <Box sx={{ flex: 1 }}><Meter percent={s.percent} /></Box>
                          <Typography variant="body2" sx={{ minWidth: 48, textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{fmt(s.percent)}%</Typography>
                        </Box>
                      </Box>
                      <Box component="td" sx={cell}><StatusChip status={s.status} /></Box>
                      <Box component="td" sx={{ ...cell, color: CHART.inkSecondary }}>{s.lastServed ? formatDate(s.lastServed) : "-"}</Box>
                    </Box>
                  ))}
                </tbody>
              </Box>
              {visible.length === 0 && (
                <Typography sx={{ color: CHART.inkMuted, textAlign: "center", py: 4 }}>No students match.</Typography>
              )}
            </Box>
          </>
        )}
      </Paper>

      <Drawer anchor="right" open={Boolean(openId)} onClose={() => openStudent(null)}>
        {openId && <StudentRecord userId={openId} onClose={() => openStudent(null)} onChanged={load} />}
      </Drawer>
    </AdminLayout>
  );
}
