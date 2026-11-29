// =============================================================================
// Feedback (toasts) - the ONE way pages report the result of an action
// -----------------------------------------------------------------------------
// The app's message rules (keep new pages consistent):
//   1. A page or list fails to load  -> <LoadError message onRetry />, shown
//      where the list would be (never an empty-list message)
//   2. An action succeeds or fails   -> toast via useFeedback():
//        const feedback = useFeedback();
//        feedback.success("Opportunity approved.");
//        feedback.error(getErrorMessage(err, "Failed to approve."));
//      (register, unregister, approve, reject, withdraw, cancel, save, post...)
//   3. A form has problems           -> message under the field, plus an inline
//      red <Alert> above the submit button for server errors (never a pop-up)
//   4. Pop-ups (Dialog / Modal) only ask for confirmation, or offer a next step
//      (e.g. "Go to Registered Opportunities" after registering)
//
// Success toasts close after 5 seconds; error toasts stay until closed, so they
// are not missed. A new message replaces the one showing.
// FeedbackProvider wraps the whole app in App.js.
// =============================================================================

import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { Snackbar, Alert } from "@mui/material";

const FeedbackContext = createContext(null);

export function FeedbackProvider({ children }) {
  // { severity: "success" | "error" | "info" | "warning", text, key } or null
  const [message, setMessage] = useState(null);

  const show = useCallback((severity, text) => {
    // key changes every time, so the same text twice still re-opens the toast
    setMessage({ severity, text, key: Date.now() });
  }, []);

  const api = useMemo(
    () => ({
      success: (text) => show("success", text),
      error: (text) => show("error", text),
      info: (text) => show("info", text),
      warning: (text) => show("warning", text),
    }),
    [show]
  );

  const close = (event, reason) => {
    if (reason === "clickaway") return; // only the X or the timer closes it
    setMessage(null);
  };

  return (
    <FeedbackContext.Provider value={api}>
      {children}
      <Snackbar
        key={message?.key}
        open={Boolean(message)}
        onClose={close}
        autoHideDuration={message?.severity === "success" || message?.severity === "info" ? 5000 : null}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
      >
        {message ? (
          <Alert
            onClose={close}
            severity={message.severity}
            variant="filled"
            sx={{ borderRadius: "14px", minWidth: 280, maxWidth: 560, alignItems: "center" }}
          >
            {message.text}
          </Alert>
        ) : (
          <span />
        )}
      </Snackbar>
    </FeedbackContext.Provider>
  );
}

export function useFeedback() {
  const context = useContext(FeedbackContext);
  if (!context) throw new Error("useFeedback must be used inside <FeedbackProvider> (App.js)");
  return context;
}
