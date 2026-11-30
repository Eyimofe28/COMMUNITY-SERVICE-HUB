// =============================================================================
// BackToList - "Back" button on two-panel pages, phones only (below 900px)
// -----------------------------------------------------------------------------
// Announcements and Attendance show the opportunity list first on a phone and
// the details after a tap; this returns to the list. Hidden from 900px, where
// both panels are side by side.
//   <BackToList onClick={() => setShowingDetail(false)} label="All opportunities" />
// =============================================================================

import { Button } from "@mui/material";
import ArrowBackRoundedIcon from "@mui/icons-material/ArrowBackRounded";

export default function BackToList({ onClick, label = "All opportunities" }) {
  return (
    <Button
      onClick={onClick}
      startIcon={<ArrowBackRoundedIcon />}
      sx={{
        display: { xs: "inline-flex", md: "none" },
        alignSelf: "flex-start",
        textTransform: "none",
        fontWeight: 600,
        color: "#0B3D2E",
        mb: 1.5,
        ml: -1,
      }}
    >
      {label}
    </Button>
  );
}
