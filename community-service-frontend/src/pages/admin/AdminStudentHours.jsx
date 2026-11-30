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
// Individual records are for admins only; the Dashboard stays grouped.
// API: GET /api/admin/students/hours, GET /api/admin/students/:id/hours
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
} from "@mui/material";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import FileDownloadRoundedIcon from "@mui/icons-material/FileDownloadRounded";
import CheckCircleRoundedIcon from "@mui/icons-material/CheckCircleRounded";

import api, { getErrorMessage } from "../../api/axios";
import AdminLayout from "../../components/admin/AdminLayout";
import LoadError from "../../components/LoadError";
import SearchField from "../../components/SearchField";
import { CHART, fmt } from "../../components/charts/ChartCard";
import { typeLabel } from "../../utils/opportunityTypes";
import { formatDate, todayOnCampus } from "../../utils/dates";
import { downloadCsv } from "../../utils/csv";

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
  { key: "hours", label: "Hours", numeric: true },
  { key: "percent", label: "Progress", numeric: true },
  { key: "status", label: "Status" },
  { key: "lastServed", label: "Last served" },
];

const cell = { py: 1.25, px: 1, borderBottom: `1px solid ${CHART.grid}` };

// ---------- One student's full record (side panel) ----------
function StudentRecord({ userId, onClose }) {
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
        [],
        ["Total hours", "", "", "", "", s.hours],
        ["Requirement", "", "", "", "", s.requiredHours],
        ["Status", "", "", "", "", STATUS[s.status].label],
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
              {fmt(s.percent)}% of the requirement · recorded hours below add up to {fmt(data.recordedTotal)}
              {data.recordedTotal === s.hours ? " (matches the total)" : " (does not match - re-save attendance)"}
            </Typography>
          </Paper>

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
    const list = data.students.filter(
      (s) =>
        (!q || `${s.firstName} ${s.lastName} ${s.email}`.toLowerCase().includes(q)) &&
        (statusFilter === "all" || s.status === statusFilter) &&
        (typeFilter === "all" || (typeFilter === "transfer" ? s.transferStatus === "confirmed" : s.transferStatus !== "confirmed"))
    );
    const val = (s) => (sort.key === "lastName" ? `${s.lastName} ${s.firstName}`.toLowerCase() : s[sort.key] ?? "");
    return [...list].sort((a, b) => (val(a) < val(b) ? -1 : val(a) > val(b) ? 1 : 0) * (sort.dir === "asc" ? 1 : -1));
  }, [data, search, statusFilter, typeFilter, sort]);

  const counts = useMemo(() => {
    const c = { all: 0, met: 0, in_progress: 0, none: 0 };
    (data?.students || []).forEach((s) => {
      c.all += 1;
      c[s.status] += 1;
    });
    return c;
  }, [data]);

  const toggleSort = (key) => setSort((s) => ({ key, dir: s.key === key && s.dir === "asc" ? "desc" : "asc" }));
  const openStudent = (id) => setParams(id ? { student: String(id) } : {});

  const exportReport = () =>
    downloadCsv(
      `graduation-clearance-${todayOnCampus()}.csv`,
      ["Last name", "First name", "Email", "Type", "Requirement (hours)", "Completed hours", "Progress (%)", "Status", "Attended", "Missed", "Last served", "Account"],
      visible.map((s) => [
        s.lastName, s.firstName, s.email, TRANSFER[s.transferStatus], s.requiredHours, s.hours, s.percent,
        STATUS[s.status].label, s.attended, s.missed, s.lastServed || "", s.accountStatus,
      ])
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
                sx={{ "& .MuiToggleButton-root": { textTransform: "none", px: 1.5 } }}>
                <ToggleButton value="all">All ({counts.all})</ToggleButton>
                <ToggleButton value="met">Met ({counts.met})</ToggleButton>
                <ToggleButton value="in_progress">In progress ({counts.in_progress})</ToggleButton>
                <ToggleButton value="none">No hours ({counts.none})</ToggleButton>
              </ToggleButtonGroup>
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

            {/* Table: header stays put, rows scroll */}
            <Box sx={{ flex: { md: 1 }, minHeight: { md: 0 }, overflow: "auto", maxHeight: { xs: 520, md: "none" } }}>
              <Box component="table" sx={{ width: "100%", borderCollapse: "collapse", fontSize: 14, minWidth: 720 }}>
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
                      <Box component="td" sx={{ ...cell, textAlign: "right", fontVariantNumeric: "tabular-nums" }}>
                        <strong>{fmt(s.hours)}</strong> <Box component="span" sx={{ color: CHART.inkMuted }}>/ {fmt(s.requiredHours)}</Box>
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
        {openId && <StudentRecord userId={openId} onClose={() => openStudent(null)} />}
      </Drawer>
    </AdminLayout>
  );
}
