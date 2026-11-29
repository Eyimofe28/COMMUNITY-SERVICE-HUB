// =============================================================================
// AuthCard - the curved card of Login and Signup (the Welcome card, mirrored)
// -----------------------------------------------------------------------------
//   <AuthCard side={<friendly message + link />} onBack={...}>
//     ...form...
//   </AuthCard>
//
// Desktop: frosted green side on the LEFT (side), the form on a white panel on
// the RIGHT whose curved edge swings the opposite way from the Welcome page.
// Phones: frosted green strip on top, a wavy white edge, then the form - laid
// out in normal flow, so a long form (Signup) can never overlap the curve.
// The card rises in when the page opens (off for reduced-motion settings).
// =============================================================================

import { Box, Paper, IconButton } from "@mui/material";
import ArrowBackRoundedIcon from "@mui/icons-material/ArrowBackRounded";

// White panel in "white on the left" coordinates, then flipped horizontally:
// after the flip the white starts 48% across at the top, bulges left to ~39.5%,
// and ends 44% across at the bottom - clear of the frosted side column (34%)
// and its text, while the form column (right 50%) stays on white.
const DESKTOP_PATH = "M0 0 L52 0 C57 0 59 12 59 24 C60 42 60.5 54 59.5 66 C58.5 80 57 90 56 100 L0 100 Z";

export default function AuthCard({ side, children, onBack, minHeight = 520 }) {
  return (
    <Paper
      elevation={0}
      sx={{
        width: { xs: "100%", sm: "92%", md: "84%" },
        maxWidth: 1100,
        minHeight: { md: minHeight },
        borderRadius: "40px",
        display: "flex",
        flexDirection: { xs: "column", md: "row" },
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
          display: { xs: "none", md: "block" },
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
          width: { xs: "100%", md: "34%" },
          boxSizing: "border-box", // padding inside the 34%, so text never reaches the curve
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          alignItems: "center",
          textAlign: "center",
          color: "#fff",
          px: 4,
          pt: { xs: 8, md: 4 },
          pb: { xs: 3, md: 4 },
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
        sx={{ display: { xs: "block", md: "none" }, width: "100%", height: 40, mb: "-1px", position: "relative", zIndex: 1 }}
      >
        <path d="M0 20 L0 10 C18 2 34 4 50 9 C66 14 82 14 100 6 L100 20 Z" fill="#fff" />
      </Box>

      {/* ---- Form (right on desktop, on white) ---- */}
      <Box
        sx={{
          position: "relative",
          zIndex: 1,
          width: { xs: "100%", md: "50%" },
          boxSizing: "border-box",
          ml: { md: "auto" },
          bgcolor: { xs: "#fff", md: "transparent" },
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          px: { xs: 3, sm: 5, md: 6 },
          py: { xs: 3, md: 5 },
        }}
      >
        {children}
      </Box>
    </Paper>
  );
}
