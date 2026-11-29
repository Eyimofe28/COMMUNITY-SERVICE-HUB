// =============================================================================
// AuthBackground - the shared page background of Welcome, Login and Signup
// -----------------------------------------------------------------------------
// Dark green gradient (site palette), two large soft mint shapes in opposite
// corners, and light "bokeh" circles in random sizes and places. The circles
// are picked ONCE when the page opens, so they don't jump while someone types.
// The decorations stay put while a tall page (Signup on a small screen) scrolls.
//
//   <AuthBackground> ...card... </AuthBackground>
// =============================================================================

import { useState } from "react";
import { Box } from "@mui/material";

const randomCircles = () =>
  Array.from({ length: 12 }, () => ({
    size: 30 + Math.random() * 90,
    top: Math.random() * 92,
    left: Math.random() * 94,
  }));

export default function AuthBackground({ children }) {
  const [circles] = useState(randomCircles);

  return (
    <Box
      sx={{
        minHeight: "100vh",
        position: "relative",
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
        px: 2,
        py: { xs: 3, md: 4 },
        boxSizing: "border-box",
        overflowX: "hidden",
      }}
    >
      {/* Fixed layer: gradient, mint shapes and circles */}
      <Box
        aria-hidden="true"
        sx={{
          position: "fixed",
          inset: 0,
          overflow: "hidden",
          zIndex: 0,
          background: "linear-gradient(135deg, #0B3D2E 0%, #144C3A 55%, #1B5C46 100%)",
        }}
      >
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

        {circles.map((c, i) => (
          <Box
            key={i}
            sx={{
              position: "absolute",
              width: `${c.size}px`,
              aspectRatio: "1",
              background: "rgba(255, 255, 255, 0.07)",
              borderRadius: "50%",
              top: `${c.top}%`,
              left: `${c.left}%`,
              filter: "blur(2px)",
            }}
          />
        ))}
      </Box>

      {/* Page content above the background */}
      <Box sx={{ position: "relative", zIndex: 1, width: "100%", display: "flex", justifyContent: "center" }}>
        {children}
      </Box>
    </Box>
  );
}
