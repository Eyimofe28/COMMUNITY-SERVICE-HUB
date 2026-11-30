// =============================================================================
// BarList - horizontal bars, one per row (hours by type, engagement ranges)
// -----------------------------------------------------------------------------
// One series -> one colour for every bar. Bars are <= 14px thick, grow from one
// baseline (square there) with a 4px rounded data end, value at the tip. Rows
// keep the order given (ranked largest-first, or a natural order like 0% ->
// met). Each row is focusable and shows its details on hover / focus.
// A "<5" value (privacy rule) draws no bar and says why in its tooltip.
//
// Props: rows [{ key, label, value, detail? }], unit? ("h"), max?
// =============================================================================

import { Box, Typography, Tooltip } from "@mui/material";
import { CHART, fmt } from "./ChartCard";

export default function BarList({ rows, unit = "", max }) {
  const numeric = rows.map((r) => (typeof r.value === "number" ? r.value : 0));
  const top = max ?? Math.max(1, ...numeric);

  return (
    <Box sx={{ display: "grid", gridTemplateColumns: "minmax(90px, 160px) 1fr", rowGap: 1.25, columnGap: 2, alignItems: "center" }}>
      {rows.map((r) => {
        const hidden = r.value === "<5";
        const value = typeof r.value === "number" ? r.value : 0;
        const tip = hidden
          ? `${r.label}: fewer than 5 students - hidden for privacy`
          : `${r.label}: ${fmt(value)}${unit ? ` ${unit}` : ""}${r.detail ? ` · ${r.detail}` : ""}`;
        return (
          <Box key={r.key} sx={{ display: "contents" }}>
            <Typography variant="body2" sx={{ color: CHART.inkSecondary, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={r.label}>
              {r.label}
            </Typography>
            <Tooltip title={tip} placement="top" arrow>
              <Box
                tabIndex={0}
                aria-label={tip}
                sx={{
                  display: "flex",
                  alignItems: "center",
                  gap: 1,
                  py: 0.5, // hit target bigger than the bar
                  borderRadius: "6px",
                  outline: "none",
                  "&:hover .bar, &:focus-visible .bar": { filter: "brightness(1.12)" },
                  "&:focus-visible": { boxShadow: `0 0 0 2px ${CHART.track}` },
                }}
              >
                {!hidden && value > 0 && (
                  <Box
                    className="bar"
                    sx={{
                      height: 14,
                      width: `${(value / top) * 85}%`,
                      minWidth: 4,
                      bgcolor: CHART.accent,
                      borderRadius: "0 4px 4px 0", // square at the baseline, rounded data end
                      transition: "width 0.4s ease",
                      "@media (prefers-reduced-motion: reduce)": { transition: "none" },
                    }}
                  />
                )}
                <Typography
                  variant="body2"
                  sx={{ color: hidden ? CHART.inkMuted : CHART.ink, fontWeight: hidden ? 400 : 600, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}
                >
                  {hidden ? "<5" : `${fmt(value)}${unit ? ` ${unit}` : ""}`}
                </Typography>
              </Box>
            </Tooltip>
          </Box>
        );
      })}
    </Box>
  );
}
