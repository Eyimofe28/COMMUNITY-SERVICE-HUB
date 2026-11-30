// =============================================================================
// Login page
// -----------------------------------------------------------------------------
// Flow: user submits email + password -> POST /api/auth/login -> on success the
// session (token, role, name) is saved with saveSession() and the user is sent
// to their role's dashboard - or, after an admin reset their password, to the
// Set password page (the temporary password is handed over in memory only).
//
// INPUT VALIDATION: empty fields are caught here before any request is sent;
//   the backend validates again (the real check).
// SECURITY: the password only lives in this component's state and is sent once,
//   over HTTPS on the school server. It is never stored in the browser.
// ERROR HANDLING: wrong credentials, too many attempts, server/network problems
//   and "session expired" all appear as a message in the card. Accounts waiting
//   for admin approval (amber) or declined (red) get a titled explanation - only
//   after the correct password, so it never reveals which emails exist.
// FORGOT PASSWORD: a "Forgot password?" link under the button explains what to
//   do on hover, keyboard focus or tap (there is no self-service reset: the
//   office gives a temporary password, see the admin Users page).
// REUSABILITY: uses the shared api client, session helpers and error formatter.
// =============================================================================

import { Box, Button, TextField, Typography, Alert, AlertTitle, Tooltip, ButtonBase } from "@mui/material";
import { useNavigate } from "react-router-dom";
import { useRef, useState } from "react";
import api, { getErrorMessage } from "../../api/axios";
import { saveSession, dashboardPathFor, takeLoginNotice } from "../../utils/auth";
import PasswordField from "../../components/PasswordField";
import AuthBackground from "../../components/auth/AuthBackground";
import AuthCard from "../../components/auth/AuthCard";
import TreeBlob from "../../components/auth/TreeBlob";
import ArrowButton from "../../components/auth/ArrowButton";
import useGrowTransition from "../../components/auth/useGrowTransition";

export default function Login() {
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  // After a successful login a circle grows from the button into the dashboard
  const submitRef = useRef(null);
  const { grow, overlay } = useGrowTransition();

  // Message shown in the card - starts with any notice left for this page
  // (e.g. "Account created", "Your session has expired")
  const [status, setStatus] = useState(() => {
    const notice = takeLoginNotice();
    return notice ? { type: notice.severity || "info", title: notice.title, text: notice.text } : null;
  });

  const handleLogin = async (e) => {
    e.preventDefault(); // stay on the page; the form is handled here
    setStatus(null);

    // Client-side check: both fields are required
    if (!email.trim() || !password) {
      setStatus({ type: "error", text: "Please enter your email and password." });
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.post("/auth/login", {
        email: email.trim().toLowerCase(),
        password,
      });

      // Save { token, role, userId, firstName }, then grow into the dashboard
      // (its light grey background) and open it
      saveSession(res.data);
      if (res.data.mustChangePassword) {
        navigate("/set-password", { state: { temporaryPassword: password } });
        return;
      }
      grow(submitRef.current, {
        from: "#0B3D2E",
        to: "#F5F5F7",
        onDone: () => navigate(dashboardPathFor(res.data.role)),
      });

    } catch (error) {
      setSubmitting(false);
      // Account approval (P5a): correct password, but the account is pending
      // (amber - a waiting state) or declined (red). Other errors stay red.
      const data = error.response?.data;
      if (error.response?.status === 403 && data?.code) {
        setStatus({
          type: data.code === "ACCOUNT_PENDING" ? "warning" : "error",
          title: data.title,
          text: data.message,
        });
        return;
      }
      setStatus({ type: "error", text: getErrorMessage(error, "Login failed. Please try again.") });
    }
  };

  return (
    <AuthBackground>
      <AuthCard
        onBack={() => navigate("/welcome")}
        side={
          <>
            <TreeBlob width="78%" maxWidth={230} sx={{ mb: 3 }} />
            <Typography variant="h4" sx={{ fontWeight: 800, mb: 1 }}>
              Welcome back!
            </Typography>
            {/* maxWidth keeps the text clear of the curve */}
            <Typography sx={{ opacity: 0.8, mb: 4, maxWidth: 280 }}>
              Log in to find opportunities and track your service hours.
            </Typography>
            <Typography variant="body2" sx={{ opacity: 0.8, mb: 1 }}>
              New here?
            </Typography>
            <Button
              variant="outlined"
              onClick={() => navigate("/signup")}
              sx={{ color: "#fff", borderColor: "rgba(255,255,255,0.8)", borderRadius: "12px", textTransform: "none", fontWeight: 600, px: 3 }}
            >
              Create an account
            </Button>
          </>
        }
      >
        <Box component="form" noValidate onSubmit={handleLogin}>
          <Typography variant="h4" sx={{ mb: 0.5, fontWeight: 800, color: "#0B3D2E" }}>
            Log in
          </Typography>
          <Typography sx={{ color: "#6B7280", mb: 3 }}>Use your MVSU email and password.</Typography>

          {status && (
            <Alert severity={status.type} sx={{ mb: 2, borderRadius: "12px" }}>
              {status.title && <AlertTitle sx={{ fontWeight: 700 }}>{status.title}</AlertTitle>}
              {status.text}
            </Alert>
          )}

          <TextField
            fullWidth
            label="Email"
            type="email"
            autoComplete="username"
            variant="outlined"
            sx={{ mb: 2 }}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />

          <PasswordField
            fullWidth
            label="Password"
            autoComplete="current-password"
            variant="outlined"
            sx={{ mb: 3 }}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />

          <ArrowButton ref={submitRef} type="submit" disabled={submitting}>
            {submitting ? "Logging in..." : "Log in"}
          </ArrowButton>

          {/* Hover, focus or tap for what to do (taps open it on phones) */}
          <Box sx={{ textAlign: "center", mt: 2 }}>
            <Tooltip
              arrow
              placement="bottom"
              enterTouchDelay={0}
              leaveTouchDelay={8000}
              title={
                <Box sx={{ p: 0.5, maxWidth: 260 }}>
                  <Typography sx={{ fontWeight: 700, fontSize: 13, mb: 0.5 }}>Forgot your password?</Typography>
                  <Typography sx={{ fontSize: 13 }}>
                    Contact the Community Service office for a temporary password. Log in with it and you'll
                    choose your own right away - the office never sees it.
                  </Typography>
                </Box>
              }
            >
              <ButtonBase
                type="button"
                disableRipple
                sx={{
                  color: "#0B3D2E",
                  fontWeight: 600,
                  fontSize: 14,
                  borderRadius: "6px",
                  px: 0.5,
                  textDecoration: "underline",
                  textDecorationColor: "rgba(11,61,46,0.35)",
                  textUnderlineOffset: "3px",
                  cursor: "help",
                  "&:hover, &.Mui-focusVisible": { textDecorationColor: "#0B3D2E" },
                  "&.Mui-focusVisible": { outline: "2px solid #0B3D2E", outlineOffset: 2 },
                }}
              >
                Forgot password?
              </ButtonBase>
            </Tooltip>
          </Box>
        </Box>
      </AuthCard>
      {overlay}
    </AuthBackground>
  );
}
