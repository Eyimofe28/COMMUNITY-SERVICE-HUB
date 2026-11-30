// =============================================================================
// AuthCard - the curved card of Login and Signup (the Welcome card, mirrored)
// -----------------------------------------------------------------------------
//   <AuthCard side={<friendly message + link />} onBack={...}>
//     ...form...
//   </AuthCard>
//
// Desktop: frosted green side on the LEFT (side), the form on a white panel on
// the RIGHT whose curved edge swings the opposite way from the Welcome page.
// Below 1200px wide (phones, tablets, small laptops): frosted green strip on
// top, a wavy white edge, then the form - laid out in normal flow, so neither
// the side text nor a long form can ever overlap the curve. The side-by-side
// curve starts at 1200px, where the side column is wide enough for its text.
// The card rises in when the page opens (off for reduced-motion settings).
// =============================================================================

import { Box, Paper, IconButton } from "@mui/material";
import ArrowBackRoundedIcon from "@mui/icons-material/ArrowBackRounded";

// White panel in "white on the left" coordinates, then flipped horizontally:
// after the flip the white starts 48% across at the top, bulges left to ~36%,
// and ends 42% across at the bottom - the form column (right 50%) stays on white.
const DESKTOP_PATH = "M0 0 L52 0 C58 0 60 12 61 24 C63 42 64.5 54 63.5 66 C62.5 80 59 90 58 100 L0 100 Z";

export default function AuthCard({ side, children, onBack, minHeight = 520 }) {
  return (
    <Paper
      elevation={0}
      sx={{
        width: { xs: "100%", sm: "92%", lg: "84%" },
        maxWidth: 1100,
        minHeight: { lg: minHeight },
        borderRadius: "40px",
        display: "flex",
        flexDirection: { xs: "column", lg: "row" },
        overflow: "hidden",
        position: "relative",
        // Frosted glass, like the Welcome card
        background: "rgba(255, 255, 255, 0.07)",
        backdropFilter: "blur(10px)",
        border: "1px solid rgba(255, 255, 255, 0.10)",
        boxShadow: "0 30px 60px rgba(0, 0, 0, 0.30)",
        // Rise in on open
        animation: "authCardIn 0.6s cubic-bezier(0.22, 1, 0.36, 1) both",
        "@keyframes authCardIn": {
          from: { opacity: 0, transform: "translateY(28px)" },
          to: { opacity: 1, transform: "translateY(0)" },
        },
        "@media (prefers-reduced-motion: reduce)": { animation: "none" },
      }}
    >
      {/* Curved white panel - desktop (mirrored Welcome curve) */}
      <Box
        component="svg"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        aria-hidden="true"
        sx={{
          position: "absolute",
          inset: 0,
          width: "100%",
          height: "100%",
          display: { xs: "none", lg: "block" },
          transform: "scaleX(-1)",
          filter: "drop-shadow(6px 0 18px rgba(0, 0, 0, 0.16))",
        }}
      >
        <path d={DESKTOP_PATH} fill="#fff" />
      </Box>

      {/* Back to the Welcome page */}
      {onBack && (
        <IconButton
          onClick={onBack}
          aria-label="Back to the welcome page"
          sx={{ position: "absolute", top: 18, left: 18, zIndex: 2, color: "#fff", bgcolor: "rgba(255,255,255,0.10)", "&:hover": { bgcolor: "rgba(255,255,255,0.2)" } }}
        >
          <ArrowBackRoundedIcon />
        </IconButton>
      )}

      {/* ---- Frosted side (left on desktop, top on phones) ---- */}
      <Box
        sx={{
          position: "relative",
          zIndex: 1,
          // 34% plus its 32px side padding (desktop widths include the padding, so the layout matches the original design under border-box)
          width: { xs: "100%", lg: "calc(34% + 64px)" },
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          alignItems: "center",
          textAlign: "center",
          color: "#fff",
          px: 4,
          pt: { xs: 8, lg: 4 },
          pb: { xs: 3, lg: 4 },
        }}
      >
        {side}
      </Box>

      {/* Wavy white edge - phones only */}
      <Box
        component="svg"
        viewBox="0 0 100 20"
        preserveAspectRatio="none"
        aria-hidden="true"
        sx={{ display: { xs: "block", lg: "none" }, width: "100%", height: 40, mb: "-1px", position: "relative", zIndex: 1 }}
      >
        <path d="M0 20 L0 10 C18 2 34 4 50 9 C66 14 82 14 100 6 L100 20 Z" fill="#fff" />
      </Box>

      {/* ---- Form (right on desktop, on white) ---- */}
      <Box
        sx={{
          position: "relative",
          zIndex: 1,
          // 50% plus its 48px side padding (desktop widths include the padding, so the layout matches the original design under border-box)
          width: { xs: "100%", lg: "calc(50% + 96px)" },
          ml: { lg: "auto" },
          bgcolor: { xs: "#fff", lg: "transparent" },
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          px: { xs: 3, sm: 5, lg: 6 },
          py: { xs: 3, lg: 5 },
        }}
      >
        {children}
      </Box>
    </Paper>
  );
}
