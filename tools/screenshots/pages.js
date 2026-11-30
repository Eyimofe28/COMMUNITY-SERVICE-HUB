// =============================================================================
// The pages the screenshot tool visits, and as whom
// -----------------------------------------------------------------------------
// [name, who, address, tap?]
//   who : "student" | "faculty" | "approver" | "admin" | null (logged out)
//   tap : on screens under 900px, also tap the first item matching this
//         selector and save "<name>-detail" (the list-then-detail pages)
// Add a page here when you add one to the app.
// =============================================================================

module.exports = [
  // Signed out
  ["auth-splash", null, "/"],
  ["auth-welcome", null, "/welcome"],
  ["auth-login", null, "/login"],
  ["auth-signup", null, "/signup"],

  // Student
  ["student-dashboard", "student", "/student/dashboard"],
  ["student-registered", "student", "/student/registered"],
  ["student-progress", "student", "/student/completed"],
  ["student-updates", "student", "/student/messages", "text=/ • /"],
  ["student-settings", "student", "/settings"],

  // Faculty
  ["faculty-dashboard", "faculty", "/faculty/dashboard"],
  ["faculty-create", "faculty", "/faculty/create"],
  ["faculty-updates", "faculty", "/faculty/messages", "text=/ • /"],
  ["faculty-attendance", "faculty", "/faculty/attendance", ".MuiListItemButton-root"],

  // Approver
  ["approver-approvals", "approver", "/approver/dashboard"],

  // Admin
  ["admin-dashboard", "admin", "/admin/dashboard"],
  ["admin-accounts", "admin", "/admin/accounts"],
  ["admin-users", "admin", "/admin/users"],
  ["admin-hours", "admin", "/admin/hours"],
  ["admin-opportunities", "admin", "/admin/opportunities"],
  ["admin-data", "admin", "/admin/data"],
  ["admin-settings", "admin", "/admin/settings"],
];
