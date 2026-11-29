// src/pages/RegisteredOpportunities.jsx
import { useEffect, useState } from "react";
import api from "../../api/axios";

import {
  Box,
  Paper,
  Typography,
  Button,
  Avatar,
  Stack,
  Divider,
  CircularProgress,
  Alert,
} from "@mui/material";

import SchoolRoundedIcon from "@mui/icons-material/SchoolRounded";

import ApartmentRoundedIcon from "@mui/icons-material/ApartmentRounded";
import CleaningServicesRoundedIcon from "@mui/icons-material/CleaningServicesRounded";
import SchoolOutlinedIcon from "@mui/icons-material/SchoolOutlined";
import VolunteerActivismRoundedIcon from "@mui/icons-material/VolunteerActivismRounded";
import WorkOutlineRoundedIcon from "@mui/icons-material/WorkOutlineRounded";

import greetingsImg from "./checklist.jpg";
import StudentSidebar from "./StudentSidebar";
import { formatDate, formatTimeRange, formatHours, hasStarted } from "../../utils/dates";
import { getErrorMessage } from "../../api/axios";
import SearchField from "../../components/SearchField";
import { matchesSearch, OPPORTUNITY_SEARCH_FIELDS } from "../../utils/search";

function getIconForCategory(category) {
  const normalized = (category || "").toLowerCase();

  if (normalized.includes("build")) return <ApartmentRoundedIcon sx={{ color: "#0B3D2E" }} />;
  if (normalized.includes("clean")) return <CleaningServicesRoundedIcon sx={{ color: "#0B3D2E" }} />;
  if (normalized.includes("tutor")) return <SchoolOutlinedIcon sx={{ color: "#0B3D2E" }} />;
  if (normalized.includes("volunteer")) return <VolunteerActivismRoundedIcon sx={{ color: "#0B3D2E" }} />;
  if (normalized.includes("office")) return <WorkOutlineRoundedIcon sx={{ color: "#0B3D2E" }} />;

  return <SchoolRoundedIcon sx={{ color: "#0B3D2E" }} />;
}

export default function RegisteredOpportunities() {
  const token = localStorage.getItem("token");

  const [registered, setRegistered] = useState([]);
  // Text in the header search box (L1); filters the list below as you type
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState(null);
  const [unregisteringId, setUnregisteringId] = useState(null);

  // Fetch registered opportunities
  useEffect(() => {
  const fetchRegistered = async () => {
    try {
      const res = await api.get(
        "/opportunity/my-registrations"
      );

      // Only opportunities whose attendance has not been recorded yet.
      // Once faculty record attendance, attended AND missed ones move to the
      // Completed (history) page.
      const notCompleted = (res.data.opportunities || []).filter(
        (opp) => opp.Attended === null || opp.Attended === undefined
      );

      setRegistered(notCompleted);
    } catch (error) {
      console.error("Error fetching registered:", error);
    } finally {
      setLoading(false);
    }
  };

  fetchRegistered();
}, [token]);


  // ---- UNREGISTER FUNCTION ----
  const handleUnregister = async (opportunityId) => {
    if (!token) return;
    setUnregisteringId(opportunityId);

    try {
      await api.delete(
        `/opportunity/unregister/${opportunityId}`
      );

      // Remove opportunity from UI instantly
      setRegistered((prev) => prev.filter((opp) => opp.Opportunity_ID !== opportunityId));
      alert("You have been unregistered.");
    } catch (err) {
      alert(getErrorMessage(err, "Failed to unregister."));
    } finally {
      setUnregisteringId(null);
    }
  };

  // Registrations matching the search box (all of them when it is empty)
  const visibleRegistered = registered.filter((opp) =>
    matchesSearch(opp, search, OPPORTUNITY_SEARCH_FIELDS)
  );

  return (
    <Box sx={{ height: "100vh", bgcolor: "#F5F5F7", display: "flex", gap: 2, paddingLeft: 3}}>
      {/* LEFT NAV */}
      <StudentSidebar active="registered" />

      {/* RIGHT MAIN AREA */}
      <Box
        sx={{
          flex: 1,
          bgcolor: "#fff",
          borderRadius: "30px",
          p: 3.5,
          overflow: "auto",
        }}
      >
        {/* Top header */}
        <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mb: 3 }}>
          <Typography variant="h5" sx={{ fontWeight: 700 }}>
            Registered Opportunities
          </Typography>

          <SearchField value={search} onChange={setSearch} placeholder="Search registrations" />
        </Box>

        {/* Greeting */}
        <Paper
          elevation={0}
          sx={{
            borderRadius: "24px",
            bgcolor: "#F0F9F5",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            px: 4,
            py: 3,
            mb: 4,
          }}
        >
          <Box>
            <Typography variant="h4" sx={{ fontWeight: 800, mb: 1 }}>
              Your Registered Opportunities
            </Typography>
            <Typography sx={{ color: "#4B5563" }}>
              Keep track of your upcoming service commitments.
            </Typography>
          </Box>

          <Avatar src={greetingsImg} sx={{ width: 96, height: 96, bgcolor: "#D1FAE5" }} />
        </Paper>

        {/* Registered List */}
        {loading ? (
          <Box sx={{ display: "flex", justifyContent: "center", mt: 10 }}>
            <CircularProgress />
          </Box>
        ) : registered.length === 0 ? (
          <Typography sx={{ textAlign: "center", color: "#6B7280", mt: 5 }}>
            You have not registered for any opportunities yet.
          </Typography>
        ) : visibleRegistered.length === 0 ? (
          <Typography sx={{ textAlign: "center", color: "#6B7280", mt: 5 }}>
            No registrations match "{search}".
          </Typography>
        ) : (
          visibleRegistered.map((opp) => {
            const id = opp.Opportunity_ID;
            const date = opp.Date ? formatDate(opp.Date) : "";
            const timeRange = formatTimeRange(opp.Start_Time, opp.End_Time);
            const isExpanded = expandedId === id;
            // After the start time: no unregistering, waiting for faculty to take attendance
            const started = hasStarted(opp.Date, opp.Start_Time);
            // Cancelled by the faculty member: shown with the reason; can be removed any time
            const cancelled = opp.Approval_Status === "Cancelled";

            return (
              <Paper
                key={id}
                sx={{
                  borderRadius: "22px",
                  p: 2.5,
                  mb: 2,
                  boxShadow: "0 10px 30px rgba(15,68,52,0.06)",
                  cursor: "pointer",
                  "&:hover": { boxShadow: "0 14px 40px rgba(15,68,52,0.12)" },
                }}
                onClick={() => setExpandedId(isExpanded ? null : id)}
              >
                {/* Top row */}
                <Box sx={{ display: "flex", justifyContent: "space-between", gap: 2 }}>
                  <Box sx={{ display: "flex", alignItems: "center", gap: 2.5 }}>
                    <Box
                      sx={{
                        width: 48,
                        height: 48,
                        borderRadius: "18px",
                        bgcolor: "#E5F6ED",
                        display: "flex",
                        justifyContent: "center",
                        alignItems: "center",
                      }}
                    >
                      {getIconForCategory(opp.Title)}
                    </Box>

                    <Box>
                      <Typography sx={{ fontWeight: 700 }}>{opp.Title}</Typography>
                      <Typography variant="body2" sx={{ color: "#6B7280" }}>
                        By {opp.Person_In_Charge || "Faculty"}
                      </Typography>
                    </Box>
                  </Box>

                  {/* Right: Date time */}
                  <Box sx={{ textAlign: "right" }}>
                    <Typography sx={{ fontWeight: 600 }}>{formatHours(opp.Duration)}</Typography>
                    <Typography variant="body2" sx={{ color: "#6B7280" }}>
                      {date} • {timeRange}
                    </Typography>
                  </Box>
                </Box>

                {/* Cancelled notice - always visible so students don't miss it */}
                {cancelled && (
                  <Alert
                    severity="warning"
                    sx={{ mt: 2 }}
                    action={
                      <Button
                        color="inherit"
                        size="small"
                        disabled={unregisteringId === id}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleUnregister(id);
                        }}
                        sx={{ textTransform: "none", fontWeight: 600 }}
                      >
                        {unregisteringId === id ? "Removing..." : "Remove"}
                      </Button>
                    }
                  >
                    <strong>Cancelled by {opp.Person_In_Charge || "the faculty member"}.</strong>{" "}
                    {opp.Cancellation_Reason}
                  </Alert>
                )}

                {/* Expandable Section */}
                {isExpanded && (
                  <>
                    <Divider sx={{ my: 2 }} />

                    <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                      <Stack spacing={1}>
                        <Typography sx={{ color: "#4B5563" }}>{opp.Description}</Typography>

                        <Typography variant="body2" sx={{ color: "#111827" }}>
                          Location: {opp.Location || "N/A"}
                        </Typography>

                        <Typography variant="body2" sx={{ color: cancelled ? "#B91C1C" : started ? "#B45309" : "#10B981" }}>
                          {cancelled
                            ? "Status: Cancelled"
                            : started
                            ? "Status: Awaiting attendance from faculty"
                            : "Status: Registered"}
                        </Typography>
                      </Stack>

                      {/* UNREGISTER BUTTON - only before the event starts
                          (cancelled ones use the Remove button above) */}
                      {!started && !cancelled && (
                      <Button
                        variant="outlined"
                        color="error"
                        disabled={unregisteringId === id}
                        sx={{
                          alignSelf: "center",
                          fontWeight: 600,
                          textTransform: "none",
                          px: 3,
                        }}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleUnregister(id);
                        }}
                      >
                        {unregisteringId === id ? "Unregistering..." : "Unregister"}
                      </Button>
                      )}
                    </Box>
                  </>
                )}
              </Paper>
            );
          })
        )}
      </Box>
    </Box>
  );
}
