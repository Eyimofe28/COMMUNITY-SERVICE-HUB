// =============================================================================
// Navigation items for the student, faculty and approver pages (AppLayout)
// -----------------------------------------------------------------------------
// One list per role. Each item: key (matched against the page's "active"),
// route, label (sidebar hover label) and short (bottom tab bar label on phones).
// Approvers keep managing the opportunities they created before being promoted,
// but cannot create new ones (so there is no Create item for them).
// Settings & Help and Log out are added by AppLayout for every role.
// =============================================================================

import HomeRoundedIcon from "@mui/icons-material/HomeRounded";
import ListAltRoundedIcon from "@mui/icons-material/ListAltRounded";
import EmojiEventsRoundedIcon from "@mui/icons-material/EmojiEventsRounded";
import CampaignRoundedIcon from "@mui/icons-material/CampaignRounded";
import DriveFileRenameOutlineRoundedIcon from "@mui/icons-material/DriveFileRenameOutlineRounded";
import ChecklistRoundedIcon from "@mui/icons-material/ChecklistRounded";
import FactCheckRoundedIcon from "@mui/icons-material/FactCheckRounded";

const STUDENT = [
  { key: "dashboard", route: "/student/dashboard", label: "Dashboard", short: "Home", Icon: HomeRoundedIcon },
  { key: "registered", route: "/student/registered", label: "Registered Opportunities", short: "Registered", Icon: ListAltRoundedIcon },
  { key: "completed", route: "/student/completed", label: "Service Progress", short: "Progress", Icon: EmojiEventsRoundedIcon },
  { key: "messages", route: "/student/messages", label: "Announcements", short: "Updates", Icon: CampaignRoundedIcon },
];

// Pages shared by faculty and approvers
const SHARED = [
  { key: "messages", route: "/faculty/messages", label: "Announcements", short: "Updates", Icon: CampaignRoundedIcon },
  { key: "attendance", route: "/faculty/attendance", label: "Attendance", short: "Attendance", Icon: ChecklistRoundedIcon },
];

const FACULTY = [
  { key: "dashboard", route: "/faculty/dashboard", label: "Dashboard", short: "Home", Icon: HomeRoundedIcon },
  { key: "create", route: "/faculty/create", label: "Create Opportunity", short: "Create", Icon: DriveFileRenameOutlineRoundedIcon },
  ...SHARED,
];

const APPROVER = [
  { key: "approvals", route: "/approver/dashboard", label: "Approvals", short: "Approvals", Icon: FactCheckRoundedIcon },
  { key: "dashboard", route: "/faculty/dashboard", label: "My Opportunities", short: "Mine", Icon: ListAltRoundedIcon },
  ...SHARED,
];

export const navItemsFor = (role) => (role === "student" ? STUDENT : role === "approver" ? APPROVER : FACULTY);
