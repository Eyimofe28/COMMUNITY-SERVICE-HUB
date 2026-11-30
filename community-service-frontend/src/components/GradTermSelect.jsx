// =============================================================================
// GradTermSelect - "Expected graduation" dropdown (G2)
// -----------------------------------------------------------------------------
//   <GradTermSelect value={{ season: "Spring", year: 2027 } | null} onChange={(term) => ...} />
//
// The choices come from the server (GET /auth/grad-terms): Spring and Fall
// from the current semester up to six years ahead, following the admin-set
// semester months. "Not sure yet" (null) is always offered. A saved term that
// is no longer offered (e.g. it has passed) is still shown so the field never
// looks empty. Pass `options` to use another list (the admin correction).
// =============================================================================

import { useEffect, useState } from "react";
import { MenuItem, TextField } from "@mui/material";
import api from "../api/axios";

const keyOf = (term) => (term ? `${term.season}-${term.year}` : "");

// Loads the terms a student may pick ([] while loading or if it fails)
export function useGradTermOptions() {
  const [options, setOptions] = useState([]);
  useEffect(() => {
    let cancelled = false;
    api
      .get("/auth/grad-terms")
      .then((res) => !cancelled && setOptions(res.data.options || []))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);
  return options;
}

export default function GradTermSelect({ value, onChange, options: given, label = "Expected graduation", ...props }) {
  const loaded = useGradTermOptions();
  const options = given || loaded;
  const current = keyOf(value);
  // Keep the saved term visible even when it is no longer a choice
  const list = value && !options.some((o) => keyOf(o) === current) ? [{ ...value, label: `${value.season} ${value.year}` }, ...options] : options;

  return (
    <TextField
      select
      label={label}
      value={list.length || !current ? current : ""}
      // Show "Not sure yet" as a real choice (label above it), not an empty box
      slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}
      onChange={(e) => {
        const picked = list.find((o) => keyOf(o) === e.target.value);
        onChange(picked ? { season: picked.season, year: picked.year } : null);
      }}
      {...props}
    >
      <MenuItem value="">
        <em>Not sure yet</em>
      </MenuItem>
      {list.map((o) => (
        <MenuItem key={keyOf(o)} value={keyOf(o)}>
          {o.label}
        </MenuItem>
      ))}
    </TextField>
  );
}
