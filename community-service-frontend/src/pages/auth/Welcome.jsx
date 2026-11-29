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
        // Dark green page (site palette); the card's frosted side shows it through
        background: "linear-gradient(135deg, #0B3D2E 0%, #144C3A 55%, #1B5C46 100%)",
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
        overflow: "hidden",
        px: 2,
      }}
    >
      {/* ---- BACKGROUND ----
          Large soft mint shapes in two corners, plus light "bokeh" circles in
          random sizes and places (a different arrangement on each visit). */}
      <Box sx={{ position: "absolute", inset: 0, overflow: "hidden" }} aria-hidden="true">
        <Box
          component="svg"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          sx={{ position: "absolute", top: "-10%", right: "-8%", width: "55%", height: "60%", opacity: 0.18 }}
        >
          <path d="M30 0 C60 -4 100 6 100 40 C100 70 80 92 52 86 C28 80 30 56 14 44 C0 34 4 4 30 0 Z" fill="#43AF8F" />
        </Box>
        <Box
          component="svg"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          sx={{ position: "absolute", bottom: "-18%", left: "-10%", width: "50%", height: "55%", opacity: 0.16 }}
        >
          <path d="M20 10 C44 -6 78 8 88 34 C98 62 76 96 46 96 C18 96 -4 74 2 48 C6 30 8 18 20 10 Z" fill="#43AF8F" />
        </Box>

        {[...Array(12)].map((_, i) => (
          <Box
            key={i}
            sx={{
              position: "absolute",
              width: `${30 + Math.random() * 90}px`,
              aspectRatio: "1",
              background: "rgba(255, 255, 255, 0.07)",
              borderRadius: "50%",
              top: `${Math.random() * 92}%`,
              left: `${Math.random() * 94}%`,
              filter: "blur(2px)",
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

          {/* Decoration: pale mint blob behind the tree */}
          <Box sx={{ position: "relative", width: "62%", maxWidth: 300, display: "flex", justifyContent: "center", mb: 2.5 }}>
            <Box
              component="svg"
              viewBox="0 0 100 100"
              aria-hidden="true"
              sx={{ position: "absolute", inset: "-14% -18%", width: "136%", height: "128%", zIndex: 0 }}
            >
              <path d="M52 4 C74 2 94 18 96 42 C98 66 84 92 58 96 C34 100 8 88 4 62 C0 38 12 20 26 12 C34 7 42 5 52 4 Z" fill="#E4F1EB" />
              <path d="M54 18 C70 18 84 30 84 48 C84 68 70 82 52 82 C34 82 18 70 18 50 C18 32 36 18 54 18 Z" fill="#D5E9DF" opacity="0.7" />
            </Box>
            <img
            src={treeImage}
            alt="welcome illustration"
            style={{
              position: "relative",
              zIndex: 1,
              width: "88%",
              maxWidth: 260,
              objectFit: "contain",
              mixBlendMode: "multiply", // blends the image's white edges into the blob
            }}
          />
          </Box>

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
