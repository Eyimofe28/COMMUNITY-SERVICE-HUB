// =============================================================================
// AdminLayout - the frame of every admin page
// -----------------------------------------------------------------------------
// A labelled green sidebar (Dashboard, Accounts, Users, Student Hours,
// Opportunities, Data, Settings, Log out) and a header with the page title, a subtitle and optional
// controls on the right (e.g. the semester filter). Cards sit on a pale green
// page, matching the rest of the app.
//
//   <AdminLayout active="dashboard" title="Dashboard" subtitle="..." actions={<... />}>
//     ...cards...
//   </AdminLayout>
//
// Desktop: the frame is exactly the window's height - the sidebar and header
// stay put and only the page content scrolls (no outer page scrollbar). With
// fill, the content area is a column and a card can fill it, scrolling only its
// own list (Users, Opportunities).
// Below 900px wide the sidebar becomes a row of icons along the top and the
// page scrolls normally.
// =============================================================================

import { useNavigate } from "react-router-dom";
import { Box, Typography, ButtonBase, Tooltip } from "@mui/material";
import SpaceDashboardRoundedIcon from "@mui/icons-material/SpaceDashboardRounded";
import HowToRegRoundedIcon from "@mui/icons-material/HowToRegRounded";
import GroupRoundedIcon from "@mui/icons-material/GroupRounded";
import EventNoteRoundedIcon from "@mui/icons-material/EventNoteRounded";
import SettingsRoundedIcon from "@mui/icons-material/SettingsRounded";
import SchoolRoundedIcon from "@mui/icons-material/SchoolRounded";
import StorageRoundedIcon from "@mui/icons-material/StorageRounded";
import LogoutRoundedIcon from "@mui/icons-material/LogoutRounded";

import { logout } from "../../utils/auth";

export const ADMIN_PAGES = [
  { key: "dashboard", label: "Dashboard", route: "/admin/dashboard", Icon: SpaceDashboardRoundedIcon },
  { key: "accounts", label: "Accounts", route: "/admin/accounts", Icon: HowToRegRoundedIcon },
  { key: "users", label: "Users", route: "/admin/users", Icon: GroupRoundedIcon },
  { key: "hours", label: "Student Hours", route: "/admin/hours", Icon: SchoolRoundedIcon },
  { key: "opportunities", label: "Opportunities", route: "/admin/opportunities", Icon: EventNoteRoundedIcon },
  { key: "data", label: "Data", route: "/admin/data", Icon: StorageRoundedIcon },
  { key: "settings", label: "Settings", route: "/admin/settings", Icon: SettingsRoundedIcon },
];

// The site's leaf, white, for the brand mark
function Leaf() {
  return (
    <Box component="svg" viewBox="0 0 24 24" aria-hidden="true" sx={{ width: 26, height: 26 }}>
      <path d="M20.5 3.5C12 3.5 5 8 5 15.5c0 1.6.4 3 1 4.2L4 21.7l1.3 1.3 2-2c1.2.6 2.6 1 4.2 1 7 0 9.9-7.6 9-18.5z" fill="#0B3D2E" />
    </Box>
  );
}

function NavItem({ label, Icon, active, onClick }) {
  return (
    <Tooltip title={label} placement="right" disableHoverListener>
      <ButtonBase
        onClick={onClick}
        aria-current={active ? "page" : undefined}
        aria-label={label}
        sx={{
          width: { md: "100%" },
          // Phones: the icons share the row (at least 40px each)
          flex: { xs: "1 0 40px", md: "none" },
          justifyContent: { xs: "center", md: "flex-start" },
          gap: 1.5,
          px: { xs: 1.25, md: 2 },
          py: 1.25,
          borderRadius: "14px",
          color: "#fff",
          fontWeight: 600,
          fontSize: 15,
          bgcolor: active ? "rgba(255,255,255,0.18)" : "transparent",
          transition: "background-color 0.2s ease",
          "&:hover": { bgcolor: active ? "rgba(255,255,255,0.22)" : "rgba(255,255,255,0.10)" },
          "&:focus-visible": { outline: "2px solid #A7F3D0", outlineOffset: 2 },
        }}
      >
        <Icon fontSize="small" />
        <Box component="span" sx={{ display: { xs: "none", md: "inline" } }}>
          {label}
        </Box>
      </ButtonBase>
    </Tooltip>
  );
}

export default function AdminLayout({ active, title, subtitle, actions, children, fill = false }) {
  const navigate = useNavigate();

  return (
    <Box
      sx={{
        minHeight: "100vh",
        height: { md: "100vh" },
        overflow: { md: "hidden" },
        bgcolor: "#E4EFEA",
        display: "flex",
        flexDirection: { xs: "column", md: "row" },
        gap: { xs: 2, md: 3 },
        p: { xs: 2, md: 3 },
        boxSizing: "border-box",
      }}
    >
      {/* ---- SIDEBAR ---- */}
      <Box
        component="nav"
        aria-label="Admin"
        sx={{
          width: { md: 230 },
          flexShrink: 0,
          borderRadius: "24px",
          p: { xs: 1.5, md: 2.5 },
          background: "linear-gradient(170deg, #0B3D2E 0%, #1F6B50 55%, #5BB894 100%)",
          display: "flex",
          flexDirection: { xs: "row", md: "column" },
          alignItems: { xs: "center", md: "stretch" },
          gap: { xs: 0.5, md: 1 },
          height: { md: "100%" },
          // Very narrow phones: the icon row swipes sideways instead of widening the page
          minWidth: 0,
          overflowX: { xs: "auto", md: "visible" },
          scrollbarWidth: "none",
          "&::-webkit-scrollbar": { display: "none" },
          boxSizing: "border-box",
        }}
      >
        {/* Brand: leaf tile the height of the two-line name, centred beside it */}
        {/* (hidden on phones to leave the row for the page icons) */}
        <Box sx={{ display: { xs: "none", md: "flex" }, alignItems: "center", gap: 1.5, mb: { md: 3.5 }, px: { md: 0.5 } }}>
          <Box sx={{ width: 46, height: 46, borderRadius: "12px", bgcolor: "#fff", display: "grid", placeItems: "center", flexShrink: 0 }}>
            <Leaf />
          </Box>
          <Box sx={{ display: { xs: "none", md: "block" }, color: "#fff", minWidth: 0 }}>
            {/* The line break is set here, so it never wraps somewhere awkward */}
            <Typography sx={{ fontWeight: 800, fontSize: 17, lineHeight: 1.15 }}>
              Community
              <br />
              Service Hub
            </Typography>
            <Typography variant="caption" sx={{ opacity: 0.8, display: "block", mt: 0.25 }}>
              Admin
            </Typography>
          </Box>
        </Box>

        {ADMIN_PAGES.map((p) => (
          <NavItem key={p.key} label={p.label} Icon={p.Icon} active={active === p.key} onClick={() => navigate(p.route)} />
        ))}

        <Box sx={{ flex: { md: 1 } }} />
        <NavItem label="Log out" Icon={LogoutRoundedIcon} onClick={() => logout()} />
      </Box>

      {/* ---- PAGE ---- */}
      <Box component="main" sx={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", minHeight: { md: 0 } }}>
        <Box
          sx={{
            bgcolor: "#fff",
            borderRadius: "20px",
            px: { xs: 2, sm: 3 },
            py: 2.25,
            mb: { xs: 2, md: 3 },
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 2,
            flexWrap: "wrap",
            boxShadow: "0 1px 2px rgba(11,61,46,0.06)",
            flexShrink: 0,
          }}
        >
          <Box>
            <Typography variant="h5" sx={{ fontWeight: 800, color: "#0B3D2E" }}>
              {title}
            </Typography>
            {subtitle && (
              <Typography variant="body2" sx={{ color: "#6B7280" }}>
                {subtitle}
              </Typography>
            )}
          </Box>
          {actions}
        </Box>

        {/* Content: scrolls inside the frame (or fills it, for one-card pages) */}
        <Box
          sx={{
            flex: { md: 1 },
            minHeight: { md: 0 },
            overflowY: { md: fill ? "hidden" : "auto" },
            overflowX: "hidden",
            display: fill ? "flex" : "block",
            flexDirection: "column",
            pr: { md: fill ? 0 : 0.5 },
          }}
        >
          {children}
        </Box>
      </Box>
    </Box>
  );
}
