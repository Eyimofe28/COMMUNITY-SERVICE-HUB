// =============================================================================
// Student Announcements - /student/messages
// -----------------------------------------------------------------------------
// Announcements are one-way (L3): faculty post updates for their opportunities
// and registered students read them here. Students cannot reply.
//
// Left: the opportunities the student is registered for (with search).
// Right: the selected opportunity's announcements, oldest first.
// Phones (below 900px): the list first; tapping one shows its announcements
// with a Back button (components/app/pageStyles listPane / detailPane).
//
// API: GET /opportunity/my-registrations, GET /communication/:opportunityId
// =============================================================================

import { useCallback, useEffect, useState } from "react";
import api, { getErrorMessage } from "../../api/axios";
import { Box, Paper, Typography, Divider, CircularProgress } from "@mui/material";

import AppLayout from "../../components/app/AppLayout";
import { TWO_PANEL, listPane, detailPane } from "../../components/app/pageStyles";
import BackToList from "../../components/app/BackToList";
import SearchField from "../../components/SearchField";
import LoadError from "../../components/LoadError";
import { matchesSearch, OPPORTUNITY_SEARCH_FIELDS } from "../../utils/search";
import { formatDate, formatTimestamp } from "../../utils/dates";

export default function StudentMessages() {
  const [loading, setLoading] = useState(true);
  const [registrations, setRegistrations] = useState([]);
  const [activeOpportunity, setActiveOpportunity] = useState(null);
  const [announcements, setAnnouncements] = useState([]);
  const [loadingAnnouncements, setLoadingAnnouncements] = useState(false);
  // Load failures show where the list would be (with "Try again")
  const [registrationsError, setRegistrationsError] = useState("");
  const [announcementsError, setAnnouncementsError] = useState("");
  // Text in the search box above the opportunity list (L1)
  const [search, setSearch] = useState("");
  // Phones: true once an opportunity was picked (shows its announcements)
  const [showingDetail, setShowingDetail] = useState(false);

  // Opportunities the student is registered for
  const loadRegistrations = useCallback(() => {
    setLoading(true);
    setRegistrationsError("");
    api
      .get("/opportunity/my-registrations")
      .then((res) => setRegistrations(res.data.opportunities || []))
      .catch((err) => setRegistrationsError(getErrorMessage(err, "Failed to load your opportunities.")))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadRegistrations();
  }, [loadRegistrations]);

  // Announcements for the selected opportunity (also used by "Try again")
  const loadAnnouncements = useCallback((opportunityId) => {
    setLoadingAnnouncements(true);
    setAnnouncementsError("");
    api
      .get(`/communication/${opportunityId}`)
      .then((res) => setAnnouncements(res.data.messages || []))
      .catch((err) => {
        setAnnouncements([]);
        setAnnouncementsError(getErrorMessage(err, "Failed to load announcements."));
      })
      .finally(() => setLoadingAnnouncements(false));
  }, []);

  useEffect(() => {
    if (activeOpportunity) loadAnnouncements(activeOpportunity);
  }, [activeOpportunity, loadAnnouncements]);

  const selectedOpp = registrations.find((o) => o.Opportunity_ID === activeOpportunity);
  const visibleRegistrations = registrations.filter((opp) =>
    matchesSearch(opp, search, OPPORTUNITY_SEARCH_FIELDS)
  );

  return (
    <AppLayout active="messages">

      {/* MAIN AREA */}
      <Box sx={TWO_PANEL}>
        {/* LEFT - registered opportunities */}
        <Box
          sx={{
            ...listPane(showingDetail),
            bgcolor: "#F0F9F5",
            borderRadius: "20px",
            px: 2,
            pt: 2,
            pb: { xs: 0.5, md: 0 },
            overflowY: { md: "auto" },
          }}
        >
          <Typography variant="h6" sx={{ fontWeight: 700, mb: 1.5 }}>
            Your Opportunities
          </Typography>

          <Box sx={{ mb: 2 }}>
            <SearchField value={search} onChange={setSearch} placeholder="Search opportunities" width="100%" />
          </Box>

          {loading ? (
            <Box sx={{ display: "flex", justifyContent: "center", mt: 3 }}>
              <CircularProgress size={24} />
            </Box>
          ) : registrationsError ? (
            <LoadError message={registrationsError} onRetry={loadRegistrations} />
          ) : registrations.length === 0 ? (
            <Typography sx={{ color: "#6B7280" }}>You are not registered for any opportunities.</Typography>
          ) : visibleRegistrations.length === 0 ? (
            <Typography sx={{ color: "#6B7280" }}>No opportunities match "{search}".</Typography>
          ) : (
            visibleRegistrations.map((opp) => (
              <Box
                key={opp.Opportunity_ID}
                onClick={() => {
                  setActiveOpportunity(opp.Opportunity_ID);
                  setShowingDetail(true);
                  window.scrollTo(0, 0);
                }}
                sx={{
                  p: 2,
                  mb: 1.5,
                  borderRadius: "16px",
                  cursor: "pointer",
                  bgcolor: activeOpportunity === opp.Opportunity_ID ? "#b0d6bf" : "#fff",
                  "&:hover": { bgcolor: "#F1F5F4" },
                  border: "1px solid #e5e5e5",
                }}
              >
                <Typography sx={{ fontWeight: 700 }}>{opp.Title}</Typography>
                <Typography sx={{ fontSize: 13, color: "#6B7280" }}>
                  {formatDate(opp.Date)} • {opp.Person_In_Charge}
                </Typography>
              </Box>
            ))
          )}
        </Box>

        {/* RIGHT - announcements */}
        <Box sx={detailPane(showingDetail)}>
          <BackToList onClick={() => setShowingDetail(false)} />
          <Typography variant="h6" sx={{ fontWeight: 700 }}>
            Announcements{selectedOpp ? ` - ${selectedOpp.Title}` : ""}
          </Typography>
          <Typography variant="body2" sx={{ color: "#6B7280" }}>
            Updates from the faculty member in charge of the opportunity.
          </Typography>

          <Divider sx={{ my: 2 }} />

          <Box sx={{ flex: { md: 1 }, minHeight: { md: 0 }, overflowY: { md: "auto" }, pr: { md: 1 } }}>
            {!activeOpportunity ? (
              <Typography sx={{ color: "#9CA3AF" }}>
                Select an opportunity on the left to see its announcements.
              </Typography>
            ) : loadingAnnouncements ? (
              <Box sx={{ display: "flex", justifyContent: "center", mt: 4 }}>
                <CircularProgress size={28} />
              </Box>
            ) : announcementsError ? (
              <LoadError message={announcementsError} onRetry={() => loadAnnouncements(activeOpportunity)} />
            ) : announcements.length === 0 ? (
              <Typography sx={{ color: "#9CA3AF" }}>No announcements yet. Check back soon!</Typography>
            ) : (
              announcements.map((msg) => (
                <Box key={msg.id} sx={{ mb: 3, maxWidth: { xs: "100%", md: "65%" } }}>
                  <Paper sx={{ p: 2, borderRadius: "14px", bgcolor: "#E5E7EB", whiteSpace: "pre-wrap" }}>
                    <Typography sx={{ fontSize: 14 }}>{msg.message}</Typography>
                  </Paper>
                  <Typography sx={{ fontSize: 12, color: "#6B7280", mt: 0.5 }}>
                    {msg.senderName} • {formatTimestamp(msg.timestamp)}
                  </Typography>
                </Box>
              ))
            )}
          </Box>
        </Box>
      </Box>
    </AppLayout>
  );
}
