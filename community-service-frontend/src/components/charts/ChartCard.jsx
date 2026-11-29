// =============================================================================
// ChartCard + shared chart tokens (admin statistics)
// -----------------------------------------------------------------------------
// One series per chart, so one validated accent colour (#178A5C - passes the
// dataviz palette checks against white: lightness, chroma, 3:1 contrast) plus a
// recessive grey. Text never wears the data colour.
//
//   <ChartCard title="..." subtitle="..." table={<table .../>}>chart</ChartCard>
//
// Every chart has a "Table" view, so no value is only reachable by hovering.
// =============================================================================

import { useState } from "react";
import { Paper, Box, Typography, ToggleButtonGroup, ToggleButton } from "@mui/material";

export const CHART = {
  accent: "#178A5C", // marks: bars, line, end dot
  accentWash: "rgba(23, 138, 92, 0.10)", // area fill (~10%)
  track: "#D1FAE5", // meter track (lighter step of the same hue)
  grid: "#E5E7EB", // hairline gridlines / axes
  ink: "#111827", // primary text
  inkSecondary: "#4B5563",
  inkMuted: "#6B7280",
  surface: "#FFFFFF",
};

// 12.5 -> "12.5", 1234 -> "1,234", 12.0 -> "12"
export const fmt = (n) =>
  n === null || n === undefined || n === "<5"
    ? n ?? "-"
    : Number(n).toLocaleString("en-US", { maximumFractionDigits: 1 });

export default function ChartCard({ title, subtitle, table, children, sx }) {
  const [view, setView] = useState("chart");
  return (
    <Paper elevation={0} sx={{ p: 3, borderRadius: "20px", boxShadow: "0 1px 2px rgba(11,61,46,0.06)", ...sx }}>
      <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 2, mb: 2 }}>
        <Box>
          <Typography variant="h6" sx={{ fontWeight: 700, color: CHART.ink }}>
            {title}
          </Typography>
          {subtitle && (
            <Typography variant="body2" sx={{ color: CHART.inkMuted }}>
              {subtitle}
            </Typography>
          )}
        </Box>
        {table && (
          <ToggleButtonGroup
            size="small"
            exclusive
            value={view}
            onChange={(e, v) => v && setView(v)}
            aria-label={`${title}: chart or table`}
            sx={{ "& .MuiToggleButton-root": { textTransform: "none", px: 1.5, py: 0.25 } }}
          >
            <ToggleButton value="chart">Chart</ToggleButton>
            <ToggleButton value="table">Table</ToggleButton>
          </ToggleButtonGroup>
        )}
      </Box>
      {view === "chart" || !table ? children : table}
    </Paper>
  );
}

// Simple, accessible table used by the "Table" views
export function DataTable({ columns, rows, caption }) {
  return (
    <Box sx={{ overflowX: "auto" }}>
      <Box component="table" sx={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
        {caption && (
          <Box component="caption" sx={{ textAlign: "left", color: CHART.inkMuted, pb: 1 }}>
            {caption}
          </Box>
        )}
        <thead>
          <tr>
            {columns.map((c) => (
              <Box
                component="th"
                key={c.key}
                scope="col"
                sx={{ textAlign: c.numeric ? "right" : "left", color: CHART.inkMuted, fontWeight: 600, py: 1, borderBottom: `1px solid ${CHART.grid}` }}
              >
                {c.label}
              </Box>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {columns.map((c) => (
                <Box
                  component="td"
                  key={c.key}
                  sx={{
                    textAlign: c.numeric ? "right" : "left",
                    py: 1,
                    borderBottom: `1px solid ${CHART.grid}`,
                    fontVariantNumeric: c.numeric ? "tabular-nums" : undefined,
                    color: CHART.ink,
                  }}
                >
                  {c.render ? c.render(r) : r[c.key]}
                </Box>
              ))}
            </tr>
          ))}
        </tbody>
      </Box>
    </Box>
  );
}
