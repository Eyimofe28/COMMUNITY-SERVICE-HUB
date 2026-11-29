// =============================================================================
// LoadError - shown where a list or page would be when it failed to load
// (message rule 1 in components/Feedback.jsx). Never show an "empty" message
// instead: "no opportunities" and "couldn't load opportunities" mean different
// things to the user.
//
//   {loadError ? <LoadError message={loadError} onRetry={load} /> : ...list...}
// =============================================================================

import { Alert, Button } from "@mui/material";

export default function LoadError({ message, onRetry, sx }) {
  return (
    <Alert
      severity="error"
      sx={{ borderRadius: "14px", alignItems: "center", ...sx }}
      action={
        onRetry && (
          <Button color="inherit" size="small" onClick={onRetry} sx={{ textTransform: "none", fontWeight: 600 }}>
            Try again
          </Button>
        )
      }
    >
      {message}
    </Alert>
  );
}
