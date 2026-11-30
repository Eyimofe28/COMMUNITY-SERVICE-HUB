// =============================================================================
// Settings & Help - /settings for students, faculty and approvers
// -----------------------------------------------------------------------------
// An interactive, one-card-at-a-time layout on a light green background. The
// current card floats with the login page's green glow:
//   1. Account   - who you are (read-only; the office contact changes details)
//   2. Password  - change password (signs out every other device)
//   3. Help      - role-aware FAQ (components/HelpFaq.jsx)
// Move between cards with the side arrows, the step buttons underneath, or the
// keyboard's left / right arrow keys. /settings#help opens the Help card
// (e.g. from the approver role card). Admins change their password on the
// Admin Dashboard, under "Admins & Settings".
//
// ACCESSIBILITY: the floating animation is switched off for people who ask
// their system for reduced motion.
//
// API: GET /auth/me (account details, member since, office contact),
//      POST /auth/change-password
// =============================================================================

import { useCallback, useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Box, Paper, Typography, Stack, CircularProgress, Avatar, Chip, IconButton, Button } from "@mui/material";
import LogoutRoundedIcon from "@mui/icons-material/LogoutRounded";
import ChevronLeftRoundedIcon from "@mui/icons-material/ChevronLeftRounded";
import ChevronRightRoundedIcon from "@mui/icons-material/ChevronRightRounded";
import PersonRoundedIcon from "@mui/icons-material/PersonRounded";
import LockRoundedIcon from "@mui/icons-material/LockRounded";
import HelpRoundedIcon from "@mui/icons-material/HelpRounded";

import api, { getErrorMessage } from "../../api/axios";
import { getSession, logout } from "../../utils/auth";
import { campusDateOf, formatDate } from "../../utils/dates";
import AppLayout from "../../components/app/AppLayout";
import { PANEL } from "../../components/app/pageStyles";
import ChangePasswordCard from "../../components/ChangePasswordCard";
import LoadError from "../../components/LoadError";
import HelpFaq from "../../components/HelpFaq";
import GradTermSelect from "../../components/GradTermSelect";
import { useFeedback } from "../../components/Feedback";

// How each role is described on the page
const ROLE_LABELS = { student: "Student", faculty: "Faculty", approver: "Faculty (Approver)" };

// The three cards, in order. `hash` is the URL fragment that opens each one.
const STEPS = [
  { key: "account", hash: "#account", label: "Account", icon: <PersonRoundedIcon fontSize="small" />, width: 520 },
  { key: "password", hash: "#password", label: "Password", icon: <LockRoundedIcon fontSize="small" />, width: 520 },
  { key: "help", hash: "#help", label: "Help & FAQ", icon: <HelpRoundedIcon fontSize="small" />, width: 760 },
];

const stepFromHash = (hash) => Math.max(0, STEPS.findIndex((s) => s.hash === hash));

// Site colours; the card uses the login page's green glow
const GREEN = "#0B3D2E";
const LIGHT_BG = "#F0F9F5";
const BORDER = "#D1FAE5";
const HOVER = "#E5F6ED";
const GLOW = "0 0 25px 5px rgba(0, 255, 140, 1)";

// Students: expected graduation, editable here (G2). Saving logs the change,
// so the office sees it on the clearance list.
function GraduationField({ graduation, onSaved }) {
  const feedback = useFeedback();
  const saved = graduation?.term ? { season: graduation.term.season, year: graduation.term.year } : null;
  const [value, setValue] = useState(saved);
  const [saving, setSaving] = useState(false);
  const changed = (value?.season ?? null) !== (saved?.season ?? null) || (value?.year ?? null) !== (saved?.year ?? null);

  const save = async () => {
    setSaving(true);
    try {
      const res = await api.put("/auth/grad-term", value || { season: null, year: null });
      feedback.success(res.data.message);
      onSaved();
    } catch (err) {
      feedback.error(getErrorMessage(err, "Failed to save your graduation term."));
    } finally {
      setSaving(false);
    }
  };

  const left = graduation?.semestersLeft;
  return (
    <Box>
      <Box sx={{ display: "flex", gap: 1.5, alignItems: "flex-start", flexWrap: "wrap" }}>
        <GradTermSelect size="small" value={value} onChange={setValue} sx={{ flex: "1 1 200px" }} />
        {changed && (
          <Button variant="contained" onClick={save} disabled={saving}
            sx={{ textTransform: "none", bgcolor: GREEN, borderRadius: "12px", "&:hover": { bgcolor: "#0d4d38" } }}>
            {saving ? "Saving..." : "Save"}
          </Button>
        )}
      </Box>
      <Typography variant="caption" sx={{ color: graduation?.passed ? "#B45309" : "#6B7280", display: "block", mt: 0.75 }}>
        {graduation?.passed
          ? "This term has passed. Choose your new expected graduation."
          : graduation?.term
          ? `${left} semester${left === 1 ? "" : "s"} left, including this one (Spring and Fall). Used by your hours planner.`
          : "Set it to plan your hours by semester."}
      </Typography>
    </Box>
  );
}

// One label / value line in the Account card
function Detail({ label, value }) {
  return (
    <Box>
      <Typography variant="body2" sx={{ color: "#6B7280" }}>
        {label}
      </Typography>
      <Typography sx={{ fontWeight: 600, wordBreak: "break-word" }}>{value || "-"}</Typography>
    </Box>
  );
}

const initialsOf = (account) =>
  `${account.firstName?.[0] || ""}${account.lastName?.[0] || ""}`.toUpperCase() || "?";

// Round arrow button beside the card
function ArrowButton({ direction, disabled, onClick, label }) {
  return (
    <IconButton
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      sx={{
        width: 52,
        height: 52,
        flexShrink: 0,
        // Phones use the card buttons above the card instead
        display: { xs: "none", sm: "inline-flex" },
        bgcolor: "#fff",
        color: GREEN,
        border: `1px solid ${BORDER}`,
        boxShadow: "0 4px 12px rgba(11,61,46,0.12)",
        "&:hover": { bgcolor: HOVER },
        "&.Mui-disabled": { bgcolor: "transparent", color: "#C9D6D0", borderColor: "transparent", boxShadow: "none" },
      }}
    >
      {direction === "left" ? <ChevronLeftRoundedIcon fontSize="large" /> : <ChevronRightRoundedIcon fontSize="large" />}
    </IconButton>
  );
}

export default function SettingsPage() {
  const location = useLocation();
  const navigate = useNavigate();

  // Account details from GET /auth/me
  const [account, setAccount] = useState(null);
  const [error, setError] = useState("");

  // Which card is showing, and which way the last move went (for the slide-in)
  const [step, setStep] = useState(() => stepFromHash(location.hash));
  const [direction, setDirection] = useState(1);

  // Account details (also used by "Try again")
  const loadAccount = useCallback(() => {
    setError("");
    api
      .get("/auth/me")
      .then((res) => setAccount(res.data))
      .catch((err) => setError(getErrorMessage(err, "Failed to load your account.")));
  }, []);

  useEffect(() => {
    loadAccount();
  }, [loadAccount]);

  // A link to /settings#help (or #password) opens that card
  useEffect(() => {
    if (location.hash) setStep(stepFromHash(location.hash));
  }, [location.hash]);

  const goTo = useCallback(
    (next) => {
      if (next < 0 || next >= STEPS.length || next === step) return;
      setDirection(next > step ? 1 : -1);
      setStep(next);
      // Keep the URL in step, so refreshing or sharing the link opens the same card
      navigate({ hash: STEPS[next].hash }, { replace: true });
    },
    [step, navigate]
  );

  // Left / right arrow keys move between cards - but not while typing in a field
  useEffect(() => {
    const onKey = (e) => {
      const tag = e.target.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || e.target.isContentEditable) return;
      if (e.key === "ArrowLeft") goTo(step - 1);
      if (e.key === "ArrowRight") goTo(step + 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [step, goTo]);

  const role = account?.role || getSession().role;
  const officeContact = account?.officeContact || "the Community Service office";
  const current = STEPS[step];


  // ---- Card contents ----
  const accountCard = !account ? (
    error ? <LoadError message={error} onRetry={loadAccount} /> : <CircularProgress size={24} />
  ) : (
    <>
      <Box sx={{ display: "flex", alignItems: "center", gap: 2, mb: 3 }}>
        <Avatar sx={{ width: 72, height: 72, bgcolor: GREEN, fontSize: 26, fontWeight: 700 }}>
          {initialsOf(account)}
        </Avatar>
        <Box>
          <Typography variant="h5" sx={{ fontWeight: 800, lineHeight: 1.2 }}>
            {account.firstName} {account.lastName}
          </Typography>
          <Chip
            label={ROLE_LABELS[account.role] || account.role}
            size="small"
            sx={{ mt: 0.75, bgcolor: "#D1FAE5", color: "#065F46", fontWeight: 600 }}
          />
        </Box>
      </Box>
      <Stack spacing={2}>
        <Detail label="Email" value={account.email} />
        {account.department && <Detail label="Department" value={account.department} />}
        {account.memberSince && <Detail label="Member since" value={formatDate(campusDateOf(account.memberSince))} />}
        {account.role === "student" && <GraduationField key={account.graduation?.term?.key || "none"} graduation={account.graduation} onSaved={loadAccount} />}
        {account.role === "student" && account.requiredHours && (
          <Detail
            label="Service hours requirement"
            value={`${account.requiredHours} hours${
              account.transferStatus === "confirmed"
                ? " (transfer student)"
                : account.transferStatus === "pending"
                ? " (transfer status waiting for confirmation)"
                : ""
            }`}
          />
        )}
        <Typography variant="body2" sx={{ color: "#6B7280" }}>
          To change your name, email or department, contact {officeContact}.
        </Typography>
      </Stack>
    </>
  );

  const passwordCard = (
    <>
      <ChangePasswordCard title="Change Password" />
      <Typography variant="body2" sx={{ color: "#6B7280", px: 3, pb: 1 }}>
        Changing your password signs you out on every other device.
      </Typography>
    </>
  );

  const helpCard = (
    <>
      <Typography variant="h6" sx={{ fontWeight: 700 }}>
        Help &amp; FAQ
      </Typography>
      <Typography variant="body2" sx={{ color: "#6B7280", mb: 2 }}>
        Answers for your role. Still stuck? Contact {officeContact}.
      </Typography>
      <Box sx={{ maxHeight: "48vh", overflowY: "auto", pr: 1 }}>
        <HelpFaq
          role={role}
          officeContact={officeContact}
          requiredHours={account?.requiredHours}
          requirements={account?.requirements}
        />
      </Box>
    </>
  );

  const content = { account: accountCard, password: passwordCard, help: helpCard }[current.key];

  return (
    <AppLayout active="settings">

      {/* MAIN AREA - dark green like the login page */}
      <Box sx={{ ...PANEL, bgcolor: LIGHT_BG }}>
        <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 2 }}>
          <Typography variant="h5" sx={{ fontWeight: 700, color: GREEN, mb: 0.5 }}>
            Settings &amp; Help
          </Typography>
          {/* Phones have no sidebar, so Log out lives here */}
          <Button
            variant="outlined"
            size="small"
            startIcon={<LogoutRoundedIcon />}
            onClick={() => logout()}
            sx={{ display: { xs: "inline-flex", md: "none" }, textTransform: "none", borderRadius: "12px", color: GREEN, borderColor: GREEN, flexShrink: 0 }}
          >
            Log out
          </Button>
        </Box>
        <Typography variant="body2" sx={{ color: "#6B7280", mb: 2, display: { xs: "none", sm: "block" } }}>
          Use the arrows (or your keyboard's arrow keys) to move between cards.
        </Typography>

        {/* STAGE: arrow - floating card - arrow */}
        {/* Phones: the card buttons sit above the card (order), no side arrows */}
        <Box sx={{ flex: { sm: 1 }, display: "flex", alignItems: { xs: "flex-start", sm: "center" }, justifyContent: "center", gap: { xs: 0, sm: 3 }, minHeight: 0, py: { xs: 2, md: 3 }, order: { xs: 2, sm: 0 } }}>
          <ArrowButton
            direction="left"
            disabled={step === 0}
            onClick={() => goTo(step - 1)}
            label={step > 0 ? `Previous: ${STEPS[step - 1].label}` : "Previous"}
          />

          {/* Outer box floats (login animation); inner box slides in on each change */}
          <Box
            sx={{
              width: "100%",
              maxWidth: current.width,
              transition: "max-width 0.3s ease",
              animation: "settingsFloat 4s ease-in-out infinite",
              "@keyframes settingsFloat": {
                "0%": { transform: "translateY(0px)" },
                "50%": { transform: "translateY(-12px)" },
                "100%": { transform: "translateY(0px)" },
              },
              "@media (prefers-reduced-motion: reduce)": { animation: "none" },
            }}
          >
            <Paper
              key={current.key}
              elevation={0}
              role="region"
              aria-label={current.label}
              sx={{
                p: current.key === "password" ? 0 : { xs: 2.5, sm: 4 },
                borderRadius: "25px",
                bgcolor: "#fff",
                boxShadow: GLOW,
                animation: `settingsSlide${direction > 0 ? "Next" : "Prev"} 0.35s ease`,
                "@keyframes settingsSlideNext": {
                  from: { opacity: 0, transform: "translateX(40px)" },
                  to: { opacity: 1, transform: "translateX(0)" },
                },
                "@keyframes settingsSlidePrev": {
                  from: { opacity: 0, transform: "translateX(-40px)" },
                  to: { opacity: 1, transform: "translateX(0)" },
                },
                "@media (prefers-reduced-motion: reduce)": { animation: "none" },
              }}
            >
              {content}
            </Paper>
          </Box>

          <ArrowButton
            direction="right"
            disabled={step === STEPS.length - 1}
            onClick={() => goTo(step + 1)}
            label={step < STEPS.length - 1 ? `Next: ${STEPS[step + 1].label}` : "Next"}
          />
        </Box>

        {/* STEP BUTTONS: jump straight to a card; also shows where you are */}
        <Box sx={{ display: "flex", justifyContent: "center", gap: { xs: 1, sm: 1.5 }, flexWrap: "wrap", order: { xs: 1, sm: 0 }, mt: { xs: 1.5, sm: 0 } }}>
          {STEPS.map((s, i) => (
            <Button
              key={s.key}
              startIcon={s.icon}
              onClick={() => goTo(i)}
              aria-current={i === step ? "step" : undefined}
              sx={{
                textTransform: "none",
                fontWeight: 600,
                borderRadius: "999px",
                px: { xs: 1.75, sm: 2.5 },
                color: i === step ? "#fff" : GREEN,
                bgcolor: i === step ? GREEN : "#fff",
                border: `1px solid ${i === step ? GREEN : BORDER}`,
                "&:hover": { bgcolor: i === step ? "#0d4d38" : HOVER },
              }}
            >
              {s.label}
            </Button>
          ))}
        </Box>
      </Box>
    </AppLayout>
  );
}
