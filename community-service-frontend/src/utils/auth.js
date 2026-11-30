// =============================================================================
// Login session helpers (frontend)
// -----------------------------------------------------------------------------
// REUSABILITY: the ONE place that knows how the session is stored. Login saves it
//   with saveSession(), every logout button calls logout(), and ProtectedRoute /
//   the API client read it with getSession() / isLoggedIn().
// SECURITY: only the signed token and non-sensitive display data are stored in the
//   browser - never the password. The token expires (see the backend), and
//   isLoggedIn() treats an expired token as logged out.
// =============================================================================

const KEYS = ["token", "role", "userId", "firstName", "mustChangePassword"];

// Home page for each role, used after login and by ProtectedRoute
const DASHBOARDS = {
  student: "/student/dashboard",
  faculty: "/faculty/dashboard",
  approver: "/approver/dashboard",
  admin: "/admin/dashboard",
};

export const dashboardPathFor = (role) => DASHBOARDS[role] || "/welcome";

// Save what the login API returned: { token, role, userId, firstName, mustChangePassword }
export function saveSession({ token, role, userId, firstName, mustChangePassword }) {
  localStorage.setItem("token", token);
  localStorage.setItem("role", role);
  localStorage.setItem("userId", String(userId));
  if (firstName) localStorage.setItem("firstName", firstName);
  setMustChangePassword(mustChangePassword === true);
}

// An admin reset this account's password: until the person chooses their own,
// every page sends them to /set-password (the backend refuses everything else
// anyway - this only keeps the screens consistent).
export const mustChangePassword = () => localStorage.getItem("mustChangePassword") === "true";
export function setMustChangePassword(value) {
  if (value) localStorage.setItem("mustChangePassword", "true");
  else localStorage.removeItem("mustChangePassword");
}

// Update the saved role/name after the backend reports a change (GET /api/auth/me)
export function updateSessionRole(role, firstName) {
  if (role) localStorage.setItem("role", role);
  if (firstName) localStorage.setItem("firstName", firstName);
}

// Swap in the fresh token the backend returns after a password change (the old
// one stops working, which is what signs out every other browser)
export function replaceToken(token) {
  if (token) localStorage.setItem("token", token);
}

export function getSession() {
  return {
    token: localStorage.getItem("token"),
    role: localStorage.getItem("role"),
    userId: Number(localStorage.getItem("userId")) || null,
    firstName: localStorage.getItem("firstName"),
  };
}

// Reads the expiry time inside the token (the token's middle part is base64 JSON).
// This is only for the UI; the backend still verifies every token's signature.
function isTokenExpired(token) {
  try {
    const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    return typeof payload.exp === "number" && payload.exp * 1000 <= Date.now();
  } catch {
    return true; // unreadable token -> treat as expired
  }
}

export function isLoggedIn() {
  const { token } = getSession();
  return Boolean(token) && !isTokenExpired(token);
}

// Clear the session and go to the login page. `reason` is shown there
// (e.g. "Your session has expired. Please log in again.").
export function logout(reason) {
  KEYS.forEach((key) => localStorage.removeItem(key));
  if (reason) setLoginNotice(reason);
  window.location.href = `${process.env.PUBLIC_URL}/login`;
}

// One-time message shown on the login page (after logout, signup, expired session).
// Pass plain text, or { severity, title, text } for a titled, coloured notice
// (severity: "info" | "success" | "warning" | "error").
export function setLoginNotice(notice) {
  const value = typeof notice === "string" ? { severity: "info", text: notice } : notice;
  sessionStorage.setItem("loginNotice", JSON.stringify(value));
}

// Read (and clear) that message - called by the login page.
// Returns { severity, title?, text } or null.
export function takeLoginNotice() {
  const stored = sessionStorage.getItem("loginNotice");
  sessionStorage.removeItem("loginNotice");
  if (!stored) return null;
  try {
    return JSON.parse(stored);
  } catch {
    return { severity: "info", text: stored }; // older plain-text value
  }
}
