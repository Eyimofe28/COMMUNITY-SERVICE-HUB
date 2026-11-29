// =============================================================================
// Splash page - the first screen (route "/")
// -----------------------------------------------------------------------------
// The title and tagline fade in; a round white "Get Started" button then fades
// in below them and opens the Welcome page (login / create account). The page
// no longer moves on by itself, so visitors go on when they are ready.
// =============================================================================

import { useNavigate } from "react-router-dom";
import { Box, Typography, Fade, ButtonBase } from "@mui/material";

export default function Splash() {
  const navigate = useNavigate();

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
          background: "linear-gradient(135deg, #0B3D2E, #1D6F5F)",
        }}
      >
        <Typography variant="h3" sx={{ color: "#fff", fontWeight: "bold", mb: 2 }}>
          Community Service Hub
        </Typography>

        <Typography sx={{ color: "#fff", opacity: 0.8 }}>
          Making service easier, faster, and smarter ✨
        </Typography>

        {/* GET STARTED - round white button, fades in just after the text */}
        <Fade in timeout={1200} style={{ transitionDelay: "900ms" }}>
          <ButtonBase
            onClick={() => navigate("/welcome")}
            aria-label="Get Started"
            sx={{
              mt: 6,
              width: 140,
              height: 140,
              borderRadius: "50%",
              bgcolor: "#fff",
              color: "#0B3D2E",
              fontSize: 18,
              fontWeight: 700,
              boxShadow: "0 12px 30px rgba(0, 0, 0, 0.25)",
              transition: "transform 0.2s ease, box-shadow 0.2s ease",
              "&:hover": { transform: "scale(1.06)", boxShadow: "0 16px 40px rgba(0, 0, 0, 0.32)" },
              "&:focus-visible": { outline: "3px solid #A7F3D0", outlineOffset: 4 },
              "@media (prefers-reduced-motion: reduce)": { transition: "none", "&:hover": { transform: "none" } },
            }}
          >
            Get Started
          </ButtonBase>
        </Fade>
      </Box>
    </Fade>
  );
}
