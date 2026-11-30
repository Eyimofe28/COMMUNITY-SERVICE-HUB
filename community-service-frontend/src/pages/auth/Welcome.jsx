import { Box, Button, Typography, Paper } from "@mui/material";
import { useNavigate } from "react-router-dom";
import AuthBackground from "../../components/auth/AuthBackground";
import TreeBlob from "../../components/auth/TreeBlob";

export default function Welcome() {
  const navigate = useNavigate();

  return (
    // Shared background with Login and Signup (components/auth/AuthBackground.jsx)
    <AuthBackground>
      {/* ---- MAIN CARD ----
          The whole card is dark green; the white panel is a shape drawn on top
          with a curved edge (an SVG path stretched to the card), so it stays
          sharp at any size. Desktop: the curve runs top to bottom and bulges
          into the green side. Phones: the card stacks and the curve runs across. */}
      <Paper
        elevation={10}
        sx={{
          width: { xs: "100%", sm: "90%", md: "80%" },
          maxWidth: 1100,
          height: { xs: "auto", md: "70vh" },
          minHeight: { xs: 560, md: 460 },
          borderRadius: "40px",
          display: "flex",
          flexDirection: { xs: "column", md: "row" },
          overflow: "hidden",
          position: "relative",
          zIndex: 2,
          // Frosted glass: a little lighter than the page, background shapes show through
          background: "rgba(255, 255, 255, 0.07)",
          backdropFilter: "blur(10px)",
          border: "1px solid rgba(255, 255, 255, 0.10)",
          boxShadow: "0 30px 60px rgba(0, 0, 0, 0.30)",
        }}
      >
        {/* Curved white panel - desktop (top 38% wide, bulging to ~63%, ending at 54%) */}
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
            filter: "drop-shadow(6px 0 18px rgba(0, 0, 0, 0.16))",
          }}
        >
          <path d="M0 0 L38 0 C47 0 50 14 54 26 C59 42 65 54 63.5 66 C62 80 56 90 53.5 100 L0 100 Z" fill="#fff" />
        </Box>

        {/* Curved white panel - phones (white top, wavy edge across) */}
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
            display: { xs: "block", md: "none" },
            filter: "drop-shadow(0 8px 18px rgba(0, 0, 0, 0.16))",
          }}
        >
          <path d="M0 0 L100 0 L100 52 C82 64 66 54 50 60 C34 66 18 68 0 62 Z" fill="#fff" />
        </Box>

        {/* ---- Left side (on the white panel) ---- */}
        <Box
          sx={{
            position: "relative",
            zIndex: 1,
            // 50% plus its 32px side padding (desktop widths include the padding, so the layout matches the original design under border-box)
            width: { xs: "100%", md: "calc(50% + 64px)" },
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexDirection: "column",
            textAlign: "center",
            p: 4,
            pb: { xs: 2, md: 4 },
          }}
        >
          {/* Decoration: faint circles on the white panel (desktop) */}
          {[
            { size: 54, top: "12%", left: "14%" },
            { size: 28, top: "22%", left: "72%" },
            { size: 40, top: "70%", left: "8%" },
            { size: 22, top: "82%", left: "62%" },
          ].map((c, i) => (
            <Box
              key={i}
              aria-hidden="true"
              sx={{
                position: "absolute",
                width: c.size,
                height: c.size,
                top: c.top,
                left: c.left,
                borderRadius: "50%",
                bgcolor: "#EEF6F2",
                display: { xs: "none", md: "block" },
              }}
            />
          ))}

          {/* The tree on its pale mint blob (shared with Login and Signup) */}
          <TreeBlob sx={{ mb: 2.5 }} />

          <Typography variant="h5" sx={{ color: "#0B3D2E", fontWeight: "bold", position: "relative" }}>
            Welcome to the Community Service Hub
          </Typography>

          <Typography sx={{ textAlign: "center", mt: 1, opacity: 0.7, position: "relative" }}>
            Find opportunities • Track hours • Build Connections
          </Typography>
        </Box>

        {/* ---- Right side (on the green, clear of the curve's bulge) ---- */}
        <Box
          sx={{
            position: "relative",
            zIndex: 1,
            // 34% plus its 32px side padding (desktop widths include the padding, so the layout matches the original design under border-box)
            width: { xs: "100%", md: "calc(34% + 64px)" },
            ml: { md: "auto" },
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            alignItems: "center",
            p: 4,
            pt: { xs: 6, md: 4 },
          }}
        >
          <Typography variant="h4" sx={{ color: "#fff", mb: 4, fontWeight: "bold" }}>
            Get Started
          </Typography>

          <Button
            variant="contained"
            fullWidth
            sx={{ maxWidth: 300, mb: 2, py: 1.5, borderRadius: 3 }}
            onClick={() => navigate("/login")}
          >
            Login
          </Button>

          <Button
            variant="outlined"
            fullWidth
            sx={{
              maxWidth: 300,
              py: 1.5,
              borderRadius: 3,
              color: "#fff",
              borderColor: "#fff",
            }}
            onClick={() => navigate("/signup")}
          >
            Create Account
          </Button>
        </Box>
      </Paper>
    </AuthBackground>
  );
}
