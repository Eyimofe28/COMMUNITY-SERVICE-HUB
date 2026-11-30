// src/pages/StudentDashboard.jsx
import { useCallback, useEffect, useState } from "react";
import api, { getErrorMessage } from "../../api/axios";
import {
  Box,
  Paper,
  Typography,
  Button,
  Avatar,
  Stack,
  Divider,
  CircularProgress,
} from "@mui/material";

import SearchField from "../../components/SearchField";
import { matchesSearch, OPPORTUNITY_SEARCH_FIELDS } from "../../utils/search";

// adjust this import path to where you put greetings.jpg
import greetingsImg from "./greetings.png";
import AppLayout from "../../components/app/AppLayout";
import { PANEL, HEADER, SEARCH_WIDTH, BANNER, BANNER_ART, SCROLL_AREA, CARD_ROW, CARD_TITLE, CARD_META, CARD_BUTTON } from "../../components/app/pageStyles";

import Modal from "@mui/material/Modal";
import { formatDate, formatTimeRange, formatHours } from "../../utils/dates";
import OpportunityTypeIcon from "../../components/OpportunityTypeIcon";
import LoadError from "../../components/LoadError";
import { useFeedback } from "../../components/Feedback";
import GraduationReminder from "../../components/GraduationReminder";
import { typeLabel } from "../../utils/opportunityTypes";

export default function StudentDashboard() {
  const [opportunities, setOpportunities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState(null);
  const [registeringId, setRegisteringId] = useState(null);
  const [error, setError] = useState("");
  // Text in the header search box (L1); filters the list below as you type
  const [search, setSearch] = useState("");

  const token = localStorage.getItem("token");
  const firstName = localStorage.getItem("firstName") || "Student";
  const [showModal, setShowModal] = useState(false);
  const feedback = useFeedback();

  // ---- Fetch approved opportunities (also used by "Try again") ----
  const fetchData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      // 1. Fetch all approved opportunities
      const approvedRes = await api.get(
        "/opportunity/approved"
      );

      const approved = approvedRes.data.opportunities || [];

      // 2. Fetch all registrations for this student
      const regRes = await api.get(
        "/opportunity/my-registrations"
      );

      const registeredList = regRes.data.opportunities || [];

      // 3. Filter out registered opportunities
      const registeredIds = new Set(
        registeredList.map((r) => r.Opportunity_ID)
      );

      const filtered = approved.filter(
        (opp) => !registeredIds.has(opp.Opportunity_ID)
      );

      setOpportunities(filtered);

    } catch (err) {
      setError(getErrorMessage(err, "Failed to load opportunities."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (token) fetchData();
  }, [token, fetchData]);

  // ---- Register for an opportunity ----
  const handleRegister = async (opportunityId) => {
  setRegisteringId(opportunityId);

  try {
    await api.post(
      `/opportunity/register/${opportunityId}`,
      {}
    );

    // Mark it registered and count the taken spot
    setOpportunities(prev =>
      prev.map(opp =>
        opp.Opportunity_ID === opportunityId
          ? { ...opp, _registered: true, Registered_Count: (opp.Registered_Count ?? 0) + 1 }
          : opp
      )
    );

    setShowModal(true);

  } catch (err) {
    // 409 = it filled up since the list was loaded: show it as full
    if (err.response?.status === 409) {
      setOpportunities(prev =>
        prev.map(opp =>
          opp.Opportunity_ID === opportunityId ? { ...opp, Registered_Count: opp.Capacity } : opp
        )
      );
    }
    feedback.error(getErrorMessage(err, "Failed to register."));
  } finally {
    setRegisteringId(null);
  }
};

  // Opportunities matching the search box (all of them when it is empty)
  const visibleOpportunities = opportunities.filter((opp) =>
    matchesSearch(opp, search, OPPORTUNITY_SEARCH_FIELDS)
  );

  return (
    
    <AppLayout active="dashboard">

      <Modal open={showModal} onClose={() => setShowModal(false)}>
        <Box
            sx={{
            position: "absolute",
            top: "50%",
            left: "50%",
            transform: "translate(-50%, -50%)",
            width: { xs: "calc(100% - 32px)", sm: 400 },
            boxSizing: "border-box",
            bgcolor: "#ffffff",
            borderRadius: "20px",
            p: 4,
            textAlign: "center",
            boxShadow: "0 0 40px rgba(0,0,0,0.2)"
            }}
        >
            <Typography variant="h5" sx={{ mb: 2, fontWeight: 700 }}>
            🎉 Registration Successful!
            </Typography>

            <Typography sx={{ mb: 3, color: "#555" }}>
            You have successfully registered for this opportunity.
            </Typography>

            <Button
            variant="contained"
            sx={{
                bgcolor: "#0B3D2E",
                py: 1.3,
                width: "100%",
                borderRadius: "10px",
                "&:hover": { bgcolor: "#0d4d38" }
            }}
            onClick={() => {
                setShowModal(false);
                window.location.href = `${process.env.PUBLIC_URL}/student/registered`;
            }}
            >
            Go to Registered Opportunities
            </Button>
        </Box>
        </Modal>

      {/* RIGHT: Main content - header, greeting and section title stay put;
          only the opportunity list scrolls (same layout as Service Progress) */}
      <Box sx={PANEL}>
        {/* Top row: greeting + search */}
        <Box sx={HEADER}>
          <Typography variant="h5" sx={{ fontWeight: 700, color: "#111827" }}>
            Dashboard
          </Typography>

          <SearchField value={search} onChange={setSearch} placeholder="Search opportunities" width={SEARCH_WIDTH} />
        </Box>

        {/* Greeting card */}
        <Paper
          elevation={0}
          sx={BANNER}
        >
          <Box>
            <Typography
              variant="h4"
              sx={{ fontWeight: 800, color: "#111827", mb: 1 }}
            >
              Hello, {firstName}!
            </Typography>
            <Typography sx={{ color: "#4B5563" }}>
              It&apos;s good to see you again. Explore new opportunities today.
            </Typography>
          </Box>

          <Avatar src={greetingsImg} alt="greetings" sx={{ ...BANNER_ART, bgcolor: "#D1FAE5" }} />
        </Paper>

        {/* Expected graduation: reminder only when not set or passed (G2) */}
        <GraduationReminder sx={{ mb: 2.5 }} />

        {/* Section title */}
        <Typography
          variant="h6"
          sx={{ mb: 1.5, fontWeight: 700, color: "#111827", flexShrink: 0 }}
        >
          Opportunities
        </Typography>

        {/* SCROLL AREA: only the list moves */}
        <Box sx={SCROLL_AREA}>
        {loading ? (
          <Box
            sx={{
              display: "flex",
              justifyContent: "center",
              mt: 6,
            }}
          >
            <CircularProgress />
          </Box>
        ) : error ? (
          <LoadError message={error} onRetry={fetchData} />
        ) : opportunities.length === 0 ? (
          <Typography sx={{ mt: 2, color: "#6B7280" }}>
            🎉 You have registered for all available opportunities.  
            Please check back soon for new ones!
          </Typography>
        ) : visibleOpportunities.length === 0 ? (
          <Typography sx={{ mt: 2, color: "#6B7280" }}>
            No opportunities match "{search}".
          </Typography>
        ) : (
          visibleOpportunities.map((opp) => {
            const id = opp.Opportunity_ID;
            const isExpanded = expandedId === id;
            // Capacity: null = no limit; otherwise how many spots are still open
            const spotsLeft = opp.Capacity ? Math.max(opp.Capacity - (opp.Registered_Count ?? 0), 0) : null;
            const isFull = spotsLeft === 0;

            const date = opp.Date
              ? formatDate(opp.Date)
              : "";
            const timeRange =
              opp.Start_Time && opp.End_Time
                ? formatTimeRange(opp.Start_Time, opp.End_Time)
                : "";

            return (
              <Paper
                key={id}
                elevation={0}
                sx={{
                  borderRadius: "22px",
                  bgcolor: "#FFFFFF",
                  mb: 2,
                  p: { xs: 2, sm: 2.5 },
                  boxShadow: "0 10px 30px rgba(15, 68, 52, 0.06)",
                  cursor: "pointer",
                  "&:hover": {
                    boxShadow: "0 14px 40px rgba(15, 68, 52, 0.12)",
                    transform: "translateY(-1px)",
                  },
                  transition: "all 0.18s ease",
                }}
                onClick={() =>
                  setExpandedId(isExpanded ? null : id)
                }
              >
                <Box sx={CARD_ROW}>
                  {/* left icon + basic info */}
                  <Box sx={CARD_TITLE}>
                    <Box
                      sx={{
                        width: 48,
                        height: 48,
                        borderRadius: "18px",
                        bgcolor: "#E5F6ED",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        flexShrink: 0,
                      }}
                    >
                      <OpportunityTypeIcon type={opp.Type} />
                    </Box>

                    <Box sx={{ minWidth: 0 }}>
                      <Typography
                        sx={{ fontWeight: 700, color: "#111827", mb: 0.3 }}
                      >
                        {opp.Title}
                      </Typography>
                      <Typography
                        variant="body2"
                        sx={{ color: "#6B7280" }}
                      >
                        By {opp.Person_In_Charge || "Faculty"} • {typeLabel(opp.Type)}
                      </Typography>
                    </Box>
                  </Box>

                  {/* middle: duration + time */}
                  <Box sx={{ ...CARD_META, mr: { sm: 2 } }}>
                    {opp.Duration && (
                      <Typography
                        variant="body2"
                        sx={{ color: "#111827", fontWeight: 600 }}
                      >
                        {formatHours(opp.Duration)}
                      </Typography>
                    )}
                    {(date || timeRange) && (
                      <Typography
                        variant="body2"
                        sx={{ color: "#6B7280" }}
                      >
                        {date} {date && timeRange && "•"} {timeRange}
                      </Typography>
                    )}
                    {/* Capacity: spots left (amber when 3 or fewer) or Full */}
                    {spotsLeft !== null && (
                      <Typography
                        variant="body2"
                        sx={{ fontWeight: 600, color: isFull ? "#B91C1C" : spotsLeft <= 3 ? "#B45309" : "#166534" }}
                      >
                        {isFull ? "Full" : `${spotsLeft} spot${spotsLeft === 1 ? "" : "s"} left`}
                      </Typography>
                    )}
                  </Box>

                  {/* right: register button */}
                  <Button
                    variant={opp._registered ? "outlined" : "contained"}
                    disabled={opp._registered || isFull || registeringId === id}
                    sx={{
                      ...CARD_BUTTON,
                      borderRadius: "999px",
                      px: 3,
                      py: 1,
                      textTransform: "none",
                      fontWeight: 600,
                      bgcolor: opp._registered ? "#FFFFFF" : "#0B3D2E",
                      color: opp._registered ? "#0B3D2E" : "#FFFFFF",
                      "&:hover": {
                        bgcolor: opp._registered ? "#F3F4F6" : "#0d4d38",
                      },
                    }}
                    onClick={(e) => {
                      e.stopPropagation(); // don’t toggle expand when clicking button
                      if (!opp._registered) {
                        handleRegister(id);
                      }
                    }}
                  >
                    {opp._registered ? "Registered" : isFull ? "Full" : "Register"}
                  </Button>
                </Box>

                {/* Expanded details */}
                {isExpanded && (
                  <>
                    <Divider sx={{ my: 2 }} />
                    <Stack spacing={0.5}>
                      {opp.Description && (
                        <Typography sx={{ color: "#4B5563" }}>
                          {opp.Description}
                        </Typography>
                      )}
                      {opp.Location && (
                        <Typography
                          variant="body2"
                          sx={{ color: "#6B7280" }}
                        >
                          Location: {opp.Location}
                        </Typography>
                      )}
                      {opp.Approval_Status && (
                        <Typography
                          variant="body2"
                          sx={{ color: "#10B981" }}
                        >
                          Status: {opp.Approval_Status}
                        </Typography>
                      )}
                    </Stack>
                  </>
                )}
              </Paper>
            );
          })
        )}
        </Box>
      </Box>
    </AppLayout>
  );
}
