// =============================================================================
// Shared, responsive building blocks for the student / faculty / approver pages
// -----------------------------------------------------------------------------
// The pages share one look: a white panel, a header (title + search), a green
// greeting banner, a list that scrolls, and opportunity cards. These sx objects
// hold the screen-size rules in ONE place so every page behaves the same:
//
//   900px and wider : the panel fills the window and only its list scrolls
//   below 900px     : the page scrolls normally (AppLayout), paddings shrink,
//                     the search box takes a full row, card details wrap
//                     under the title, and the banner drops its picture on
//                     the narrowest screens.
//
// Usage: <Box sx={PANEL}>, <Box sx={{ ...HEADER, mb: 2 }}>, <SearchField width={SEARCH_WIDTH} />
// =============================================================================

// The white page panel
export const PANEL = {
  flex: 1,
  minWidth: 0,
  bgcolor: "#fff",
  borderRadius: { xs: "22px", md: "30px" },
  p: { xs: 2, sm: 3, md: 3.5 },
  display: "flex",
  flexDirection: "column",
  overflow: { md: "hidden" },
};

// Page title on the left, search (or other controls) on the right; wraps on phones
export const HEADER = {
  display: "flex",
  flexWrap: "wrap",
  justifyContent: "space-between",
  alignItems: "center",
  gap: 1.5,
  mb: { xs: 2, md: 3 },
  flexShrink: 0,
};

// Search box width: its own full row on phones
export const SEARCH_WIDTH = { xs: "100%", sm: 260 };

// Green greeting banner and its parts
export const BANNER = {
  borderRadius: { xs: "18px", md: "24px" },
  bgcolor: "#F0F9F5",
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  gap: 2,
  px: { xs: 2.5, md: 4 },
  py: { xs: 2, md: 3 },
  mb: { xs: 2.5, md: 3 },
  flexShrink: 0,
};
export const BANNER_ART = { width: { sm: 80, md: 96 }, height: { sm: 80, md: 96 }, display: { xs: "none", sm: "flex" }, flexShrink: 0 };

// The list area: scrolls on its own from 900px; part of the page scroll below
export const SCROLL_AREA = {
  flex: { md: 1 },
  minHeight: { md: 0 },
  overflowY: { md: "auto" },
  pr: { md: 1 },
  pt: 1,
};

// An opportunity card's top row: icon + title on the left, details on the right.
// Below 600px the details wrap onto their own line under the title.
export const CARD_ROW = {
  display: "flex",
  flexWrap: { xs: "wrap", sm: "nowrap" },
  justifyContent: "space-between",
  alignItems: "center",
  columnGap: 2,
  rowGap: 1.5,
};
export const CARD_TITLE = { display: "flex", alignItems: "center", gap: { xs: 1.5, sm: 2.5 }, minWidth: 0, flex: { xs: "1 1 100%", sm: "1 1 auto" } };
// Details block: right-aligned beside the title; left-aligned under it on phones
export const CARD_META = { textAlign: { xs: "left", sm: "right" }, flexShrink: 0 };
// A card's main button: full width on phones
export const CARD_BUTTON = { flexShrink: 0, width: { xs: "100%", sm: "auto" } };

// Tabs that swipe sideways when they don't fit (pass as Tabs props)
export const SCROLLABLE_TABS = { variant: "scrollable", scrollButtons: false, allowScrollButtonsMobile: true };

// Two-panel pages (Announcements, Attendance): list on the left, details on the
// right from 900px. Below 900px only one shows at a time - the list, then the
// details after picking an item (with a Back button, see BackToList).
//   showingDetail: true once the user picked an item on a phone
export const listPane = (showingDetail, width = 330) => ({
  display: { xs: showingDetail ? "none" : "flex", md: "flex" },
  flexDirection: "column",
  width: { xs: "100%", md: width },
  boxSizing: "border-box", // padding stays inside the width (no sideways scroll)
  flexShrink: 0,
  minHeight: { md: 0 },
});
export const detailPane = (showingDetail) => ({
  display: { xs: showingDetail ? "flex" : "none", md: "flex" },
  flexDirection: "column",
  flex: 1,
  minWidth: 0,
  minHeight: { md: 0 },
});
// The white panel of a two-panel page: a row from 900px
export const TWO_PANEL = {
  ...PANEL,
  flexDirection: { xs: "column", md: "row" },
  gap: 3,
  p: { xs: 2, sm: 3, md: 4 },
};
