import { Box, Button, Typography, Paper } from "@mui/material";
import { useNavigate } from "react-router-dom";
import treeImage from "./tree4.jpg"; // <-- your local image

export default function Welcome() {
  const navigate = useNavigate();

  return (
    <Box
      sx={{
        height: "100vh",
        position: "relative",
        background: "#43af8fff",
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
        overflow: "hidden",
        px: 2,
      }}
    >
      {/* ---- BACKGROUND BLOBS ---- */}
      <Box sx={{ position: "absolute", inset: 0, overflow: "hidden" }}>
        {/* Brighter green circles */}
        {[...Array(9)].map((_, i) => (
          <Box
            key={i}
            sx={{
              position: "absolute",
              width: `${60 + Math.random() * 80}px`,
              height: `${60 + Math.random() * 80}px`,
              background: "#144C3A", // brighter green
              borderRadius: "50%",
              top: `${Math.random() * 90}%`,
              left: `${Math.random() * 90}%`,
              filter: "blur(15px)",
            }}
          />
        ))}
      </Box>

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
          height: { xs: "auto", md: "70%" },
          minHeight: { xs: 560, md: 460 },
          borderRadius: "40px",
          display: "flex",
          flexDirection: { xs: "column", md: "row" },
          overflow: "hidden",
          position: "relative",
          zIndex: 2,
          background: "linear-gradient(135deg, #0B3D2E, #144C3A)",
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
            filter: "drop-shadow(10px 0 28px rgba(0, 0, 0, 0.28))",
          }}
        >
          <path d="M0 0 L38 0 C46 0 50 10 53 22 C57 38 64 48 63 62 C62 76 56 88 54 100 L0 100 Z" fill="#fff" />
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
            filter: "drop-shadow(0 10px 24px rgba(0, 0, 0, 0.28))",
          }}
        >
          <path d="M0 0 L100 0 L100 52 C82 64 66 54 50 60 C34 66 18 68 0 62 Z" fill="#fff" />
        </Box>

        {/* ---- Left side (on the white panel) ---- */}
        <Box
          sx={{
            position: "relative",
            zIndex: 1,
            width: { xs: "100%", md: "50%" },
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexDirection: "column",
            textAlign: "center",
            p: 4,
            pb: { xs: 2, md: 4 },
          }}
        >
          <img
            src={treeImage}
            alt="welcome illustration"
            style={{
              width: "55%",
              maxWidth: 260,
              marginBottom: 20,
              objectFit: "contain",
            }}
          />

          <Typography variant="h5" sx={{ color: "#0B3D2E", fontWeight: "bold" }}>
            Welcome to the Community Service Hub
          </Typography>

          <Typography sx={{ textAlign: "center", mt: 1, opacity: 0.7 }}>
            Find opportunities • Track hours • Build Connections
          </Typography>
        </Box>

        {/* ---- Right side (on the green, clear of the curve's bulge) ---- */}
        <Box
          sx={{
            position: "relative",
            zIndex: 1,
            width: { xs: "100%", md: "34%" },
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
    </Box>
  );
}
