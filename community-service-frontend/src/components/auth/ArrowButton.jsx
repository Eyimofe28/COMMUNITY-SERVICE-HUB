// =============================================================================
// ArrowButton - the dark green submit button of Login and Signup; an arrow
// slides in on hover / keyboard focus (same touch as the Splash button).
// Takes the usual MUI Button props:  <ArrowButton type="submit">Log in</ArrowButton>
// =============================================================================

import { forwardRef } from "react";
import { Button } from "@mui/material";
import ArrowForwardRoundedIcon from "@mui/icons-material/ArrowForwardRounded";

const ArrowButton = forwardRef(function ArrowButton({ children, sx, ...props }, ref) {
  return (
    <Button
      ref={ref}
      variant="contained"
      fullWidth
      endIcon={<ArrowForwardRoundedIcon />}
      {...props}
      sx={{
        bgcolor: "#0B3D2E",
        py: 1.4,
        borderRadius: "12px",
        fontWeight: 700,
        textTransform: "none",
        fontSize: "1rem",
        "&:hover": { bgcolor: "#0d4d38" },
        "& .MuiButton-endIcon": {
          width: 0,
          ml: 0,
          opacity: 0,
          overflow: "hidden",
          transform: "translateX(-6px)",
          transition: "all 0.25s ease",
        },
        "&:hover .MuiButton-endIcon, &:focus-visible .MuiButton-endIcon": {
          width: 20,
          ml: 1,
          opacity: 1,
          transform: "translateX(0)",
        },
        "@media (prefers-reduced-motion: reduce)": { "& .MuiButton-endIcon": { transition: "none" } },
        ...sx,
      }}
    >
      {children}
    </Button>
  );
});

export default ArrowButton;
