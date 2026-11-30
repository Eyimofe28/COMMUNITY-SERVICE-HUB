// =============================================================================
// Data - /admin/data (admins only): READ-ONLY view of the database tables
// -----------------------------------------------------------------------------
// Pick a table to see its rows: 50 per page, search, sort by any column, and
// export to CSV. Values are shown readably (dates, times, Yes / No) and IDs
// come with names. Password hashes are never shown, and nothing can be edited
// here - changes go through the app's own pages so its rules stay intact.
// The Supabase dashboard remains for full database administration.
//
// API: GET /api/admin/data, GET /api/admin/data/:table
// =============================================================================

import { useCallback, useEffect, useState } from "react";
import { Box, Paper, Typography, Button, ButtonBase, CircularProgress, TableSortLabel } from "@mui/material";
import FileDownloadRoundedIcon from "@mui/icons-material/FileDownloadRounded";
import LockRoundedIcon from "@mui/icons-material/LockRounded";

import api, { getErrorMessage } from "../../api/axios";
import AdminLayout from "../../components/admin/AdminLayout";
import LoadError from "../../components/LoadError";
import SearchField from "../../components/SearchField";
import { CHART, fmt } from "../../components/charts/ChartCard";
import { formatDate, formatTime, formatTimestamp, todayOnCampus } from "../../utils/dates";
import { downloadCsv } from "../../utils/csv";

const card = { p: 3, borderRadius: "20px", boxShadow: "0 1px 2px rgba(11,61,46,0.06)" };
const cell = { py: 1, px: 1.25, borderBottom: `1px solid ${CHART.grid}`, whiteSpace: "nowrap", verticalAlign: "top" };

// A value shown by its column type
function show(value, type) {
  if (value === null || value === undefined || value === "") return "-";
  if (type === "bool") return value ? "Yes" : "No";
  if (type === "date") return formatDate(value);
  if (type === "time") return formatTime(value);
  if (type === "datetime") return formatTimestamp(value);
  if (type === "number") return fmt(value);
  return String(value);
}

export default function AdminData() {
  const [tables, setTables] = useState(null);
  const [tablesError, setTablesError] = useState("");
  const [active, setActive] = useState("users");
  const [query, setQuery] = useState({ page: 1, search: "", sort: "", dir: "asc" });
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [exporting, setExporting] = useState(false);

  const loadTables = useCallback(() => {
    setTablesError("");
    api
      .get("/admin/data")
      .then((res) => setTables(res.data.tables))
      .catch((err) => setTablesError(getErrorMessage(err, "Failed to list the tables.")));
  }, []);
  useEffect(loadTables, [loadTables]);

  const loadRows = useCallback(() => {
    setLoading(true);
    setError("");
    api
      .get(`/admin/data/${active}`, { params: { page: query.page, search: query.search || undefined, sort: query.sort || undefined, dir: query.dir } })
      .then((res) => setData(res.data))
      .catch((err) => setError(getErrorMessage(err, "Failed to read the table.")))
      .finally(() => setLoading(false));
  }, [active, query]);
  useEffect(loadRows, [loadRows]);

  const pickTable = (key) => {
    setActive(key);
    setQuery({ page: 1, search: "", sort: "", dir: "asc" });
    setData(null);
  };
  const toggleSort = (key) =>
    setQuery((q) => ({ ...q, page: 1, sort: key, dir: (q.sort || data?.sort) === key && q.dir === "asc" ? "desc" : "asc" }));

  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  const exportTable = async () => {
    setExporting(true);
    try {
      const res = await api.get(`/admin/data/${active}`, { params: { export: 1, search: query.search || undefined, sort: query.sort || undefined, dir: query.dir } });
      downloadCsv(
        `${active}-${todayOnCampus()}.csv`,
        res.data.columns.map((c) => c.label),
        res.data.rows.map((r) => res.data.columns.map((c) => (c.type === "bool" ? (r[c.key] ? "Yes" : "No") : r[c.key])))
      );
    } finally {
      setExporting(false);
    }
  };

  return (
    <AdminLayout fill active="data" title="Data" subtitle="Read-only view of the database tables">
      <Box sx={{ display: "grid", gridTemplateColumns: { xs: "minmax(0, 1fr)", md: "240px minmax(0, 1fr)" }, gap: 3, flex: { md: 1 }, minHeight: { md: 0 } }}>
        {/* Table picker */}
        <Paper elevation={0} sx={{ ...card, p: 2, overflowY: "auto" }}>
          <Typography variant="body2" sx={{ fontWeight: 700, px: 1, mb: 1 }}>
            Tables
          </Typography>
          {tablesError ? (
            <LoadError message={tablesError} onRetry={loadTables} />
          ) : !tables ? (
            <CircularProgress size={22} />
          ) : (
            tables.map((t) => (
              <ButtonBase
                key={t.key}
                onClick={() => pickTable(t.key)}
                aria-current={active === t.key ? "true" : undefined}
                sx={{
                  width: "100%",
                  justifyContent: "space-between",
                  px: 1.25,
                  py: 1,
                  borderRadius: "10px",
                  bgcolor: active === t.key ? "#E5F6ED" : "transparent",
                  "&:hover": { bgcolor: active === t.key ? "#E5F6ED" : "#F3F8F6" },
                }}
              >
                <Typography variant="body2" sx={{ fontWeight: active === t.key ? 700 : 500 }}>{t.label}</Typography>
                <Typography variant="caption" sx={{ color: CHART.inkMuted, fontVariantNumeric: "tabular-nums" }}>{fmt(t.rows)}</Typography>
              </ButtonBase>
            ))
          )}
          <Box sx={{ display: "flex", gap: 1, alignItems: "flex-start", mt: 2, px: 1, color: CHART.inkMuted }}>
            <LockRoundedIcon sx={{ fontSize: 16, mt: "2px" }} aria-hidden="true" />
            <Typography variant="caption">
              Read-only. Password hashes are never shown. Make changes through the app's pages.
            </Typography>
          </Box>
        </Paper>

        {/* Rows */}
        <Paper elevation={0} sx={{ ...card, display: "flex", flexDirection: "column", minWidth: 0, minHeight: { md: 0 } }}>
          <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 2, flexWrap: "wrap", mb: 2 }}>
            <Box>
              <Typography variant="h6" sx={{ fontWeight: 700 }}>{data?.table.label || tables?.find((t) => t.key === active)?.label}</Typography>
              <Typography variant="body2" sx={{ color: CHART.inkMuted }}>{data?.table.description}</Typography>
            </Box>
            <Box sx={{ display: "flex", gap: 1.5, flexWrap: "wrap" }}>
              <SearchField value={query.search} onChange={(v) => setQuery((q) => ({ ...q, search: v, page: 1 }))} placeholder="Search this table" width={220} />
              <Button variant="outlined" startIcon={<FileDownloadRoundedIcon />} onClick={exportTable} disabled={!data || data.total === 0 || exporting}
                sx={{ textTransform: "none", borderRadius: "12px", color: "#0B3D2E", borderColor: "#0B3D2E" }}>
                {exporting ? "Exporting..." : "Export CSV"}
              </Button>
            </Box>
          </Box>

          {error ? (
            <LoadError message={error} onRetry={loadRows} />
          ) : !data ? (
            <CircularProgress size={26} />
          ) : (
            <>
              {/* Header stays put; rows scroll both ways inside this box only */}
              <Box sx={{ flex: { md: 1 }, minHeight: { md: 0 }, overflow: "auto", maxHeight: { xs: 520, md: "none" }, opacity: loading ? 0.5 : 1, transition: "opacity 0.2s ease" }}>
                <Box component="table" sx={{ borderCollapse: "collapse", fontSize: 13.5, minWidth: "100%" }}>
                  <thead>
                    <tr>
                      {data.columns.map((c) => (
                        <Box component="th" key={c.key} scope="col"
                          sx={{ ...cell, textAlign: c.type === "number" ? "right" : "left", position: "sticky", top: 0, bgcolor: "#fff", zIndex: 1 }}>
                          <TableSortLabel active={data.sort === c.key} direction={data.sort === c.key ? data.dir : "asc"} onClick={() => toggleSort(c.key)}
                            sx={{ fontWeight: 600, color: CHART.inkSecondary }}>
                            {c.label}
                          </TableSortLabel>
                        </Box>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {data.rows.map((r, i) => (
                      <tr key={i}>
                        {data.columns.map((c) => {
                          const text = show(r[c.key], c.type);
                          return (
                            <Box component="td" key={c.key} title={text.length > 60 ? text : undefined}
                              sx={{ ...cell, textAlign: c.type === "number" ? "right" : "left", maxWidth: 320, overflow: "hidden", textOverflow: "ellipsis",
                                fontVariantNumeric: c.type === "number" ? "tabular-nums" : undefined }}>
                              {text}
                            </Box>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </Box>
                {data.rows.length === 0 && (
                  <Typography sx={{ color: CHART.inkMuted, textAlign: "center", py: 4 }}>No rows match.</Typography>
                )}
              </Box>

              {/* Pages */}
              <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", pt: 1.5, mt: 1, borderTop: `1px solid ${CHART.grid}` }}>
                <Typography variant="body2" sx={{ color: CHART.inkMuted }}>
                  {data.total === 0 ? "0 rows" : `${fmt((data.page - 1) * data.pageSize + 1)}-${fmt(Math.min(data.page * data.pageSize, data.total))} of ${fmt(data.total)} rows`}
                </Typography>
                {pages > 1 && (
                  <Box sx={{ display: "flex", gap: 1, alignItems: "center" }}>
                    <Button size="small" disabled={data.page <= 1 || loading} onClick={() => setQuery((q) => ({ ...q, page: q.page - 1 }))} sx={{ textTransform: "none" }}>
                      ← Previous
                    </Button>
                    <Typography variant="body2" sx={{ color: CHART.inkSecondary }}>Page {data.page} of {pages}</Typography>
                    <Button size="small" disabled={data.page >= pages || loading} onClick={() => setQuery((q) => ({ ...q, page: q.page + 1 }))} sx={{ textTransform: "none" }}>
                      Next →
                    </Button>
                  </Box>
                )}
              </Box>
            </>
          )}
        </Paper>
      </Box>
    </AdminLayout>
  );
}
