// =============================================================================
// Splash page - the first screen (route "/")
// -----------------------------------------------------------------------------
// The title and tagline fade in; a round white "Get Started" button then fades
// in below them. The page waits for the visitor (no timer).
//
// Button effects:
//   - Pulse rings: soft mint rings ripple out every few seconds ("click me")
//   - Hover: a small leaf (the site icon's leaf) springs in above the text and
//     an arrow slides in after it
//   - Click: a circle grows from the button to fill the screen, turning from
//     white to the Welcome page's dark green, then the Welcome page opens - so
//     the button "becomes" the next page
// For visitors whose device asks for reduced motion, all of this is off and the
// button simply opens the Welcome page.
// =============================================================================

import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Box, Typography, Fade, ButtonBase } from "@mui/material";
import ArrowForwardRoundedIcon from "@mui/icons-material/ArrowForwardRounded";

const SIZE = 140; // button diameter in px
const EXPAND_MS = 650; // click animation length
const DARK_GREEN = "#0B3D2E"; // Welcome page background

const prefersReducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

// Small leaf matching the site icon (green leaf with a vein)
function Leaf(props) {
  return (
    <Box component="svg" viewBox="0 0 24 24" aria-hidden="true" {...props}>
      <path d="M20.5 3.5C12 3.5 5 8 5 15.5c0 1.6.4 3 1 4.2L4 21.7l1.3 1.3 2-2c1.2.6 2.6 1 4.2 1 7 0 9.9-7.6 9-18.5z" fill="#43AF8F" />
      <path d="M7 20.2C10 15 13.5 10.8 18 7.5" stroke="#0B3D2E" strokeWidth="1.4" strokeLinecap="round" fill="none" />
    </Box>
  );
}

export default function Splash() {
  const navigate = useNavigate();
  // Where the click animation starts (button centre on screen), or null
  const [expandFrom, setExpandFrom] = useState(null);

  const handleClick = (e) => {
    if (expandFrom) return; // already on its way
    if (prefersReducedMotion()) {
      navigate("/welcome");
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    setExpandFrom({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });
    // Navigate when the circle has filled the screen
    setTimeout(() => navigate("/welcome"), EXPAND_MS);
  };

  // Scale needed for a SIZE circle at the click point to cover the whole window
  const coverScale = expandFrom
    ? (2 * Math.hypot(Math.max(expandFrom.x, window.innerWidth - expandFrom.x), Math.max(expandFrom.y, window.innerHeight - expandFrom.y))) / SIZE + 0.2
    : 1;

  const ring = (delay) => ({
    position: "absolute",
    inset: 0,
    borderRadius: "50%",
    border: "2px solid rgba(167, 243, 208, 0.7)",
    animation: `splashPulse 2.6s ease-out ${delay} infinite`,
    pointerEvents: "none",
    "@keyframes splashPulse": {
      "0%": { transform: "scale(1)", opacity: 0.8 },
      "100%": { transform: "scale(1.9)", opacity: 0 },
    },
    "@media (prefers-reduced-motion: reduce)": { display: "none" },
  });

  return (
    <Fade in timeout={2000}>
      <Box
        sx={{
          height: "100vh",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          alignItems: "center",
          textAlign: "center",
          px: 2,
          overflow: "hidden",
          background: "linear-gradient(135deg, #0B3D2E, #1D6F5F)",
        }}
      >
        <Typography variant="h3" sx={{ color: "#fff", fontWeight: "bold", mb: 2 }}>
          Community Service Hub
        </Typography>

        <Typography sx={{ color: "#fff", opacity: 0.8 }}>
          Making service easier, faster, and smarter ✨
        </Typography>

        {/* GET STARTED - fades in just after the text */}
        <Fade in timeout={1200} style={{ transitionDelay: "900ms" }}>
          <Box sx={{ position: "relative", width: SIZE, height: SIZE, mt: 7 }}>
            {/* Pulse rings (two, half a beat apart) */}
            <Box sx={ring("0s")} aria-hidden="true" />
            <Box sx={ring("1.3s")} aria-hidden="true" />

            <ButtonBase
              onClick={handleClick}
              aria-label="Get Started"
              sx={{
                position: "relative",
                width: SIZE,
                height: SIZE,
                borderRadius: "50%",
                bgcolor: "#fff",
                color: DARK_GREEN,
                fontSize: 18,
                fontWeight: 700,
                boxShadow: "0 12px 30px rgba(0, 0, 0, 0.25)",
                transition: "transform 0.25s ease, box-shadow 0.25s ease",
                // Leaf and arrow are hidden until hover / keyboard focus
                "& .splash-leaf": {
                  position: "absolute",
                  top: 26,
                  left: "50%",
                  width: 26,
                  height: 26,
                  transform: "translateX(-50%) scale(0) rotate(-40deg)",
                  opacity: 0,
                  transition: "transform 0.35s cubic-bezier(0.34, 1.56, 0.64, 1), opacity 0.2s ease",
                },
                "& .splash-arrow": {
                  fontSize: 20,
                  width: 0,
                  ml: 0,
                  opacity: 0,
                  transform: "translateX(-6px)",
                  transition: "all 0.25s ease",
                },
                "& .splash-label": { display: "flex", alignItems: "center", transition: "transform 0.25s ease" },
                "&:hover, &:focus-visible": {
                  transform: "scale(1.07)",
                  boxShadow: "0 16px 40px rgba(0, 0, 0, 0.32)",
                  "& .splash-leaf": { transform: "translateX(-50%) scale(1) rotate(0deg)", opacity: 1 },
                  "& .splash-arrow": { width: 20, ml: 0.5, opacity: 1, transform: "translateX(0)" },
                  "& .splash-label": { transform: "translateY(10px)" },
                },
                "&:focus-visible": { outline: "3px solid #A7F3D0", outlineOffset: 6 },
                "@media (prefers-reduced-motion: reduce)": {
                  transition: "none",
                  "&:hover, &:focus-visible": { transform: "none" },
                  "& .splash-leaf, & .splash-arrow, & .splash-label": { transition: "none" },
                },
              }}
            >
              <Leaf className="splash-leaf" />
              <Box component="span" className="splash-label">
                Get Started
                <ArrowForwardRoundedIcon className="splash-arrow" />
              </Box>
            </ButtonBase>
          </Box>
        </Fade>

        {/* CLICK: circle grows from the button, white -> dark green, to fill the screen */}
        {expandFrom && (
          <Box
            aria-hidden="true"
            sx={{
              position: "fixed",
              zIndex: 1300,
              width: SIZE,
              height: SIZE,
              left: expandFrom.x - SIZE / 2,
              top: expandFrom.y - SIZE / 2,
              borderRadius: "50%",
              pointerEvents: "none",
              animation: `splashExpand ${EXPAND_MS}ms cubic-bezier(0.65, 0, 0.35, 1) forwards`,
              "@keyframes splashExpand": {
                "0%": { transform: "scale(1)", backgroundColor: "#fff" },
                "45%": { backgroundColor: "#fff" },
                "100%": { transform: `scale(${coverScale})`, backgroundColor: DARK_GREEN },
              },
            }}
          />
        )}
      </Box>
    </Fade>
  );
}
