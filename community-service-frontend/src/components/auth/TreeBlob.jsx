// =============================================================================
// TreeBlob - the site's tree illustration sitting on a pale mint blob
// (Welcome, Login, Signup). The picture has a white background: it is clipped
// to an oval (no square corners) and blended into the blob only - the wrapper
// is its own blending group (isolation), so it also works on the frosted
// green panels of Login and Signup, not just on white.
//   <TreeBlob width="62%" maxWidth={300} />
// =============================================================================

import { Box } from "@mui/material";
import treeImage from "../../pages/auth/tree4.jpg";

export default function TreeBlob({ width = "62%", maxWidth = 300, sx }) {
  return (
    <Box sx={{ position: "relative", width, maxWidth, display: "flex", justifyContent: "center", isolation: "isolate", ...sx }}>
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
        alt="Community Service Hub tree illustration"
        style={{
          position: "relative",
          zIndex: 1,
          width: "88%",
          maxWidth: 260,
          objectFit: "contain",
          mixBlendMode: "multiply", // white background takes on the blob colour
          clipPath: "ellipse(57% 57% at 50% 50%)", // trims the square corners only
        }}
      />
    </Box>
  );
}
