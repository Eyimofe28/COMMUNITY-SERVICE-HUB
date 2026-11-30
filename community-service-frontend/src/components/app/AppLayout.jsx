// =============================================================================
// AppLayout - the frame of every student, faculty and approver page (R1)
// -----------------------------------------------------------------------------
//   <AppLayout active="registered">
//     <Box sx={{ flex: 1, bgcolor: "#fff", borderRadius: "30px", ... }}>...page...</Box>
//   </AppLayout>
//
// The navigation comes from the role saved at login (refreshed on every page
// load by ProtectedRoute), so a page only says which item is active.
//
// 900px and wider (laptops, desktops, landscape tablets): the green sidebar on
//   the left, and the frame is exactly the window's height - no outer page
//   scrollbar; each page scrolls its own lists.
// Below 900px (phones, portrait tablets): no sidebar. A green tab bar is fixed
//   to the bottom of the screen (thumb reach) with each page plus Settings;
//   Log out is on the Settings page. The page scrolls normally, with room
//   left at the bottom so the bar never covers the last item.
//
// Pages change with client-side navigation (no full reload).
// =============================================================================

import { useNavigate } from "react-router-dom";
import { Box, ButtonBase, Stack, Typography } from "@mui/material";
import SettingsRoundedIcon from "@mui/icons-material/SettingsRounded";
import LogoutRoundedIcon from "@mui/icons-material/LogoutRounded";

import SidebarButton from "../SidebarButton";
import { getSession, logout } from "../../utils/auth";
import { navItemsFor } from "./navItems";

const GREEN = "#0B3D2E";
const GREEN_ACTIVE = "#164F3C";
const TAB_BAR_HEIGHT = 64;

const SETTINGS = { key: "settings", route: "/settings", label: "Settings & Help", short: "Settings", Icon: SettingsRoundedIcon };

// ---------- 900px and wider: the vertical sidebar ----------
function Sidebar({ items, active, go }) {
  return (
    <Box
      component="nav"
      aria-label="Main"
      sx={{
        display: { xs: "none", md: "flex" },
        width: 90,
        flexShrink: 0, // never squeezed by wide page content
        bgcolor: GREEN,
        borderRadius: "40px",
        flexDirection: "column",
        alignItems: "center",
        py: 3,
        mr: 3,
      }}
    >
      {/* Logo */}
      <Box
        aria-hidden="true"
        sx={{
          width: 46,
          height: 46,
          borderRadius: "16px",
          bgcolor: "#fff",
          color: GREEN,
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
          fontWeight: 800,
          fontSize: 22,
          mb: 5,
          flexShrink: 0,
        }}
      >
        C
      </Box>

      <Stack spacing={3} flexGrow={1} alignItems="center">
        {items.map((item) => (
          <SidebarButton key={item.key} icon={<item.Icon />} label={item.label} active={active === item.key} onClick={() => go(item.route)} />
        ))}
      </Stack>

      <SidebarButton icon={<SettingsRoundedIcon />} label={SETTINGS.label} active={active === "settings"} onClick={() => go(SETTINGS.route)} sx={{ height: 50 }} />
      <SidebarButton icon={<LogoutRoundedIcon />} label="Log out" onClick={() => logout()} sx={{ height: 50, mt: 2 }} />
    </Box>
  );
}

// ---------- Below 900px: the bottom tab bar ----------
function TabBar({ items, active, go }) {
  return (
    <Box
      component="nav"
      aria-label="Main"
      sx={{
        display: { xs: "flex", md: "none" },
        position: "fixed",
        // Full width on phones; a centred 560px bar on tablets
        left: 0,
        right: 0,
        mx: "auto",
        width: "calc(100% - 16px)",
        maxWidth: 560,
        bottom: "calc(8px + env(safe-area-inset-bottom))",
        height: TAB_BAR_HEIGHT,
        bgcolor: GREEN,
        borderRadius: "22px",
        boxShadow: "0 6px 20px rgba(11,61,46,0.25)",
        px: 0.5,
        zIndex: (theme) => theme.zIndex.appBar,
      }}
    >
      {[...items, SETTINGS].map((item) => {
        const isActive = active === item.key;
        return (
          <ButtonBase
            key={item.key}
            onClick={() => go(item.route)}
            aria-label={item.label}
            aria-current={isActive ? "page" : undefined}
            sx={{
              flex: 1,
              minWidth: 0,
              my: 0.75,
              mx: 0.25,
              borderRadius: "16px",
              flexDirection: "column",
              gap: 0.25,
              color: "#fff",
              opacity: isActive ? 1 : 0.72,
              bgcolor: isActive ? GREEN_ACTIVE : "transparent",
              transition: "background-color 0.15s ease, opacity 0.15s ease",
              "&.Mui-focusVisible": { outline: "2px solid #fff", outlineOffset: -2 },
            }}
          >
            <item.Icon sx={{ fontSize: 24 }} />
            <Typography component="span" sx={{ fontSize: 11, fontWeight: isActive ? 700 : 500, lineHeight: 1.2, maxWidth: "100%", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {item.short}
            </Typography>
          </ButtonBase>
        );
      })}
    </Box>
  );
}

export default function AppLayout({ active, children }) {
  const navigate = useNavigate();
  const items = navItemsFor(getSession().role);
  const go = (route) => navigate(route);

  return (
    <Box
      sx={{
        bgcolor: "#F5F5F7",
        display: "flex",
        flexDirection: { xs: "column", md: "row" },
        gap: 2,
        // 900px+: exactly the window's height, nothing scrolls outside the panels
        height: { md: "100vh" },
        overflow: { md: "hidden" },
        // Phones / portrait tablets: normal page scroll, room for the tab bar
        minHeight: { xs: "100dvh", md: 0 },
        // (general padding first so the side-specific values below win)
        p: { xs: 1, sm: 1.5, md: 0 },
        pl: { md: 3 },
        pb: { xs: `calc(${TAB_BAR_HEIGHT + 20}px + env(safe-area-inset-bottom))`, md: 0 },
      }}
    >
      <Sidebar items={items} active={active} go={go} />
      {children}
      <TabBar items={items} active={active} go={go} />
    </Box>
  );
}
