// =============================================================================
// AreaTrend - one series over time (verified hours per week / month)
// -----------------------------------------------------------------------------
// 2px line, ~10% area wash, hairline gridlines, an end dot (r 4, 2px surface
// ring) labelled with its value. Hover / arrow keys move a crosshair that snaps
// to the nearest point; the tooltip shows the value first, then the date.
// No legend: one series, the card title names it.
//
// Props: points [{ start: "YYYY-MM-DD", hours, attendees }], unit "week" | "month"
// =============================================================================

import { useEffect, useRef, useState } from "react";
import { Box, Typography } from "@mui/material";
import { CHART, fmt } from "./ChartCard";

const HEIGHT = 220;
const PAD = { top: 16, right: 56, bottom: 28, left: 40 };

// Container width, kept up to date (so hairlines and text stay crisp)
function useWidth() {
  const ref = useRef(null);
  const [width, setWidth] = useState(600);
  useEffect(() => {
    if (!ref.current || typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.max(280, entry.contentRect.width)));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, width];
}

// Clean axis ticks: 0 and 3-4 round steps up to at least the maximum
function niceTicks(max) {
  if (max <= 0) return [0, 1];
  const raw = max / 4;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw);
  const top = Math.ceil(max / step) * step;
  const ticks = [];
  for (let v = 0; v <= top + 1e-9; v += step) ticks.push(Math.round(v * 100) / 100);
  return ticks;
}

const label = (ymd, unit) => {
  const [y, m, d] = ymd.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  return unit === "month"
    ? date.toLocaleDateString("en-US", { month: "short", year: "numeric" })
    : date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
};

export default function AreaTrend({ points, unit }) {
  const [ref, width] = useWidth();
  const [active, setActive] = useState(null); // index under the crosshair

  if (!points.length) {
    return (
      <Typography sx={{ color: CHART.inkMuted, py: 6, textAlign: "center" }}>
        No verified hours in this period yet.
      </Typography>
    );
  }

  const ticks = niceTicks(Math.max(...points.map((p) => p.hours)));
  const top = ticks[ticks.length - 1];
  const plotW = width - PAD.left - PAD.right;
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  const x = (i) => PAD.left + (points.length === 1 ? plotW / 2 : (i / (points.length - 1)) * plotW);
  const y = (v) => PAD.top + plotH - (v / top) * plotH;

  const line = points.map((p, i) => `${i ? "L" : "M"}${x(i)},${y(p.hours)}`).join(" ");
  const area = `${line} L${x(points.length - 1)},${y(0)} L${x(0)},${y(0)} Z`;
  const last = points.length - 1;
  // X labels: first, middle and last only
  const xLabels = [...new Set([0, Math.floor(last / 2), last])];

  const nearest = (clientX) => {
    const rect = ref.current.getBoundingClientRect();
    const px = clientX - rect.left;
    let best = 0;
    points.forEach((_, i) => {
      if (Math.abs(x(i) - px) < Math.abs(x(best) - px)) best = i;
    });
    return best;
  };

  const onKey = (e) => {
    if (e.key === "ArrowRight") setActive((i) => Math.min(last, (i ?? -1) + 1));
    if (e.key === "ArrowLeft") setActive((i) => Math.max(0, (i ?? last + 1) - 1));
    if (e.key === "Escape") setActive(null);
  };

  const p = active !== null ? points[active] : null;

  return (
    <Box ref={ref} sx={{ position: "relative", width: "100%" }}>
      <svg
        width={width}
        height={HEIGHT}
        role="img"
        aria-label={`Verified hours by ${unit}. Use the left and right arrow keys to read each ${unit}.`}
        tabIndex={0}
        onKeyDown={onKey}
        onPointerMove={(e) => setActive(nearest(e.clientX))}
        onPointerLeave={() => setActive(null)}
        onBlur={() => setActive(null)}
        style={{ display: "block", outline: "none", touchAction: "pan-y" }}
      >
        {/* Gridlines + y ticks (hairline, recessive) */}
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.left} x2={PAD.left + plotW} y1={y(t)} y2={y(t)} stroke={CHART.grid} strokeWidth="1" />
            <text x={PAD.left - 8} y={y(t)} dy="0.32em" textAnchor="end" fontSize="12" fill={CHART.inkMuted} style={{ fontVariantNumeric: "tabular-nums" }}>
              {fmt(t)}
            </text>
          </g>
        ))}
        {/* X labels */}
        {xLabels.map((i) => (
          <text key={i} x={x(i)} y={HEIGHT - 8} textAnchor={i === 0 && points.length > 1 ? "start" : i === last && points.length > 1 ? "end" : "middle"} fontSize="12" fill={CHART.inkMuted}>
            {label(points[i].start, unit)}
          </text>
        ))}

        {/* Area wash + 2px line */}
        <path d={area} fill={CHART.accentWash} />
        <path d={line} fill="none" stroke={CHART.accent} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />

        {/* Crosshair */}
        {p && (
          <>
            <line x1={x(active)} x2={x(active)} y1={PAD.top} y2={PAD.top + plotH} stroke={CHART.inkMuted} strokeWidth="1" />
            <circle cx={x(active)} cy={y(p.hours)} r="5" fill={CHART.accent} stroke={CHART.surface} strokeWidth="2" />
          </>
        )}

        {/* End dot + end label (the one value labelled directly) */}
        <circle cx={x(last)} cy={y(points[last].hours)} r="4" fill={CHART.accent} stroke={CHART.surface} strokeWidth="2" />
        <text x={x(last) + 10} y={y(points[last].hours)} dy="0.32em" fontSize="12" fontWeight="600" fill={CHART.ink}>
          {fmt(points[last].hours)} h
        </text>
      </svg>

      {/* Tooltip: value first, then the date */}
      {p && (
        <Box
          role="status"
          sx={{
            position: "absolute",
            top: 4,
            left: Math.min(Math.max(x(active) + 12, 0), width - 170),
            bgcolor: CHART.surface,
            border: `1px solid ${CHART.grid}`,
            borderRadius: "10px",
            px: 1.5,
            py: 1,
            boxShadow: "0 6px 18px rgba(0,0,0,0.10)",
            pointerEvents: "none",
            minWidth: 150,
          }}
        >
          <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
            <Box sx={{ width: 12, height: 2, bgcolor: CHART.accent, borderRadius: 1 }} />
            <Typography sx={{ fontWeight: 700, color: CHART.ink }}>{fmt(p.hours)} hours</Typography>
          </Box>
          <Typography variant="caption" sx={{ color: CHART.inkSecondary, display: "block" }}>
            {unit === "week" ? "Week of " : ""}
            {label(p.start, unit)} · {p.attendees} attended
          </Typography>
        </Box>
      )}
    </Box>
  );
}

export { label as periodLabel };
