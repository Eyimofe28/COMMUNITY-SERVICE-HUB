// =============================================================================
// Faculty Announcements - /faculty/messages (faculty and approvers)
// -----------------------------------------------------------------------------
// Announcements are one-way (L3): the faculty member posts updates for one of
// their opportunities and every registered student can read them on the
// student Announcements page. Students cannot reply.
//
// Phones (below 900px): the list first; tapping one shows its announcements
// with a Back button (components/app/pageStyles listPane / detailPane).
// Left: the faculty member's Approved and Pending opportunities (with search).
// Right: the selected opportunity's announcements, oldest first, and the box
// to post a new one (only enabled once the opportunity is approved).
//
// API: GET /opportunity/my-submissions, GET/POST /communication/:opportunityId
// =============================================================================

import { useCallback, useEffect, useState } from "react";
import api, { getErrorMessage } from "../../api/axios";
import { Box, Typography, TextField, Button, Divider } from "@mui/material";

import AppLayout from "../../components/app/AppLayout";
import { TWO_PANEL, listPane, detailPane } from "../../components/app/pageStyles";
import BackToList from "../../components/app/BackToList";
import SearchField from "../../components/SearchField";
import LoadError from "../../components/LoadError";
import { useFeedback } from "../../components/Feedback";
import { ApproverRoleNote, ApproverNothingYet, isApproverSession } from "../../components/ApproverRole";
import { matchesSearch, OPPORTUNITY_SEARCH_FIELDS } from "../../utils/search";
import { formatDate, formatTimestamp } from "../../utils/dates";

export default function FacultyMessages() {
  const [opportunities, setOpportunities] = useState([]);
  const [selectedOpp, setSelectedOpp] = useState(null);
  const [announcements, setAnnouncements] = useState([]);
  const [messageInput, setMessageInput] = useState("");
  const [posting, setPosting] = useState(false);
  // Load failures show where the list would be; posting results are toasts
  const [oppsError, setOppsError] = useState("");
  const [announcementsError, setAnnouncementsError] = useState("");
  const feedback = useFeedback();
  // Text in the search box above the opportunity list (L1)
  const [search, setSearch] = useState("");
  // Phones: true once an opportunity was picked (shows its announcements)
  const [showingDetail, setShowingDetail] = useState(false);

  // The faculty member's opportunities that can have announcements
  const loadOpportunities = useCallback(() => {
    setOppsError("");
    api
      .get("/opportunity/my-submissions")
      .then((res) => {
        const rows = res.data.submissions || [];
        setOpportunities(
          rows.filter((opp) => opp.Approval_Status === "Approved" || opp.Approval_Status === "Pending")
        );
      })
      .catch((err) => setOppsError(getErrorMessage(err, "Failed to load your opportunities.")));
  }, []);

  useEffect(() => {
    loadOpportunities();
  }, [loadOpportunities]);

  const fetchAnnouncements = async (opportunityId) => {
    setAnnouncementsError("");
    try {
      const res = await api.get(`/communication/${opportunityId}`);
      setAnnouncements(res.data.messages || []);
    } catch (err) {
      setAnnouncementsError(getErrorMessage(err, "Failed to load announcements."));
    }
  };

  const handleSelect = (opp) => {
    setSelectedOpp(opp);
    setAnnouncements([]);
    setMessageInput("");
    fetchAnnouncements(opp.Opportunity_ID);
  };

  // Post an announcement (the backend only accepts it for approved opportunities)
  const postAnnouncement = async () => {
    if (!messageInput.trim() || !selectedOpp || posting) return;
    setPosting(true);
    try {
      await api.post(`/communication/${selectedOpp.Opportunity_ID}`, { message: messageInput });
      setMessageInput("");
      feedback.success("Announcement posted.");
      await fetchAnnouncements(selectedOpp.Opportunity_ID);
    } catch (err) {
      feedback.error(getErrorMessage(err, "Failed to post the announcement."));
    } finally {
      setPosting(false);
    }
  };

  const canPost = selectedOpp?.Approval_Status === "Approved";
  const visibleOpportunities = opportunities.filter((opp) =>
    matchesSearch(opp, search, OPPORTUNITY_SEARCH_FIELDS)
  );

  return (
    <AppLayout active="messages">

      {/* MAIN CONTENT */}
      <Box sx={TWO_PANEL}>
        {/* LEFT - opportunity list */}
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

          {oppsError ? (
            <LoadError message={oppsError} onRetry={loadOpportunities} />
          ) : opportunities.length === 0 && isApproverSession() ? (
            <ApproverNothingYet />
          ) : opportunities.length === 0 ? (
            <Typography sx={{ color: "#9CA3AF" }}>
              You have no approved or pending opportunities yet.
            </Typography>
          ) : visibleOpportunities.length === 0 ? (
            <Typography sx={{ color: "#9CA3AF" }}>No opportunities match "{search}".</Typography>
          ) : (
            visibleOpportunities.map((opp) => (
              <Box
                key={opp.Opportunity_ID}
                onClick={() => {
                  handleSelect(opp);
                  setShowingDetail(true);
                  window.scrollTo(0, 0);
                }}
                sx={{
                  p: 2,
                  mb: 1.5,
                  borderRadius: "16px",
                  cursor: "pointer",
                  bgcolor: selectedOpp?.Opportunity_ID === opp.Opportunity_ID ? "#E8F5ED" : "#fff",
                  "&:hover": { bgcolor: "#F1F5F4" },
                  border: "1px solid #e5e5e5",
                }}
              >
                <Typography sx={{ fontWeight: 700 }}>{opp.Title}</Typography>
                <Typography sx={{ fontSize: 13, color: "#6B7280" }}>
                  {formatDate(opp.Date)} • {opp.Approval_Status}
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
            Everyone registered for the opportunity can read these. Students cannot reply.
          </Typography>

          <ApproverRoleNote page="messages" sx={{ mt: 2 }} />

          <Divider sx={{ my: 2 }} />

          <Box sx={{ flex: { md: 1 }, minHeight: { md: 0 }, overflowY: { md: "auto" }, pr: { md: 1 } }}>
            {!selectedOpp ? (
              <Typography sx={{ color: "#9CA3AF" }}>
                Select an opportunity to see and post its announcements.
              </Typography>
            ) : announcementsError ? (
              <LoadError message={announcementsError} onRetry={() => fetchAnnouncements(selectedOpp.Opportunity_ID)} />
            ) : announcements.length === 0 ? (
              <Typography sx={{ color: "#9CA3AF" }}>No announcements have been posted yet.</Typography>
            ) : (
              announcements.map((msg) => (
                <Box key={msg.id} sx={{ mb: 3 }}>
                  <Box
                    sx={{
                      display: "inline-block",
                      bgcolor: "#E5E7EB",
                      px: 2,
                      py: 1,
                      borderRadius: "12px",
                      mb: 0.5,
                      whiteSpace: "pre-wrap",
                    }}
                  >
                    <Typography>{msg.message}</Typography>
                  </Box>
                  <Typography sx={{ fontSize: 12, color: "#9CA3AF" }}>
                    {msg.senderName} • {formatTimestamp(msg.timestamp)}
                  </Typography>
                </Box>
              ))
            )}
          </Box>

          {/* POST BOX */}
          {selectedOpp && (
            <Box sx={{ display: "flex", flexDirection: { xs: "column", sm: "row" }, gap: { xs: 1.5, sm: 2 }, mt: 2 }}>
              <TextField
                fullWidth
                disabled={!canPost || posting}
                placeholder={
                  canPost
                    ? "Write an announcement for registered students..."
                    : "You can post announcements once this opportunity is approved."
                }
                value={messageInput}
                onChange={(e) => setMessageInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") postAnnouncement();
                }}
                sx={{ bgcolor: "#F3F4F6", borderRadius: "12px" }}
              />
              <Button
                variant="contained"
                disabled={!canPost || posting || !messageInput.trim()}
                onClick={postAnnouncement}
                sx={{
                  bgcolor: "#0B3D2E",
                  px: 4,
                  py: { xs: 1.2, sm: 0 },
                  borderRadius: "12px",
                  textTransform: "none",
                  fontWeight: 600,
                  "&:hover": { bgcolor: "#0d4d38" },
                }}
              >
                {posting ? "Posting..." : "Post"}
              </Button>
            </Box>
          )}
        </Box>
      </Box>
    </AppLayout>
  );
}
