// =============================================================================
// useGrowTransition - a circle grows from a button until it fills the screen,
// changing colour, then the next page opens (Splash "Get Started", Login).
//
//   const { grow, overlay } = useGrowTransition();
//   grow(buttonElement, { from: "#fff", to: "#0B3D2E", onDone: () => navigate("/welcome") });
//   return <>...{overlay}</>;
//
// With reduced-motion settings, onDone runs straight away (no animation).
// =============================================================================

import { useRef, useState } from "react";
import { Box } from "@mui/material";

const SIZE = 140; // starting circle diameter (px)
export const GROW_MS = 650;

const prefersReducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

export default function useGrowTransition() {
  // { x, y, from, to, scale, start } while growing, else null
  const [state, setState] = useState(null);
  const running = useRef(false);

  const grow = (element, { from = "#fff", to = "#0B3D2E", onDone }) => {
    if (running.current) return; // ignore double clicks
    if (prefersReducedMotion() || !element) {
      onDone?.();
      return;
    }
    running.current = true;
    const rect = element.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    // Scale needed for the circle to cover the farthest corner of the window
    const scale =
      (2 * Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y))) / SIZE + 0.2;
    // Start as big as the button itself (round Splash button = 1, Log in button smaller)
    const start = Math.min(rect.width, rect.height) / SIZE;
    setState({ x, y, from, to, scale, start });
    setTimeout(() => {
      running.current = false;
      onDone?.();
    }, GROW_MS);
  };

  const overlay = state && (
    <Box
      aria-hidden="true"
      sx={{
        position: "fixed",
        zIndex: 1300,
        width: SIZE,
        height: SIZE,
        left: state.x - SIZE / 2,
        top: state.y - SIZE / 2,
        borderRadius: "50%",
        pointerEvents: "none",
        animation: `growToPage ${GROW_MS}ms cubic-bezier(0.65, 0, 0.35, 1) forwards`,
        "@keyframes growToPage": {
          "0%": { transform: `scale(${state.start})`, backgroundColor: state.from },
          "45%": { backgroundColor: state.from },
          "100%": { transform: `scale(${state.scale})`, backgroundColor: state.to },
        },
      }}
    />
  );

  return { grow, overlay };
}
