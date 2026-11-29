// src/pages/CompletedOpportunities.jsx
import { useCallback, useEffect, useState } from "react";
import api, { getErrorMessage } from "../../api/axios";

import {
  Box,
  Paper,
  Typography,
  Divider,
  CircularProgress,
  Tabs,
  Tab,
  Alert,
} from "@mui/material";

import StudentSidebar from "./StudentSidebar";
import { formatDate, formatTimeRange, formatHours, attendanceCorrectableUntil } from "../../utils/dates";
import SearchField from "../../components/SearchField";
import LoadError from "../../components/LoadError";
import HoursPlanner, { PLAN_GOLD } from "../../components/HoursPlanner";
import { REQUIRED_HOURS, sumHours } from "../../utils/serviceProgress";
import { matchesSearch, OPPORTUNITY_SEARCH_FIELDS } from "../../utils/search";
import OpportunityTypeIcon from "../../components/OpportunityTypeIcon";
import { typeLabel } from "../../utils/opportunityTypes";

export default function CompletedOpportunities() {
  const token = localStorage.getItem("token");

  const [completed, setCompleted] = useState([]);
  // Past opportunities the student was marked absent from (earn 0 hours)
  const [missed, setMissed] = useState([]);
  // Hours of registered opportunities whose attendance is not recorded yet (planner)
  const [upcomingHours, setUpcomingHours] = useState(0);
  // This student's requirement (admin-set; standard or confirmed transfer)
  const [requiredHours, setRequiredHours] = useState(REQUIRED_HOURS);
  const [transferStatus, setTransferStatus] = useState("none");
  // 0 = Completed tab, 1 = Missed tab, 2 = Plan your hours (golden tab)
  const [tab, setTab] = useState(0);
  const [loading, setLoading] = useState(true);
  // Text in the header search box (L1). Filters the history lists only; the
  // hours total and the tab counts always include everything.
  const [search, setSearch] = useState("");


  const [loadError, setLoadError] = useState("");

  // History (also used by "Try again")
  const fetchCompleted = useCallback(async () => {
      setLoading(true);
      setLoadError("");
      try {
        const [res, me] = await Promise.all([
          api.get("/opportunity/my-registrations"),
          api.get("/auth/me"),
        ]);
        setRequiredHours(Number(me.data.requiredHours) || REQUIRED_HOURS);
        setTransferStatus(me.data.transferStatus || "none");

        // History: attended ones count toward hours, missed ones (Attended = false)
        // are listed separately. Not-yet-recorded ones stay on the Registered page.
        // Newest first (the API returns oldest first)
        const all = [...(res.data.opportunities || [])].reverse();
        setCompleted(all.filter((opp) => opp.Attended === true));
        setMissed(all.filter((opp) => opp.Attended === false));
        setUpcomingHours(
          sumHours(
            all
              .filter((opp) => (opp.Attended === null || opp.Attended === undefined) && opp.Approval_Status === "Approved")
              .map((opp) => opp.Duration)
          )
        );
      } catch (err) {
        setLoadError(getErrorMessage(err, "Failed to load your service history."));
      } finally {
        setLoading(false);
      }
  }, []);

  useEffect(() => {
    fetchCompleted();
  }, [token, fetchCompleted]);

  const totalHours = sumHours(completed.map((opp) => opp.Hours_Earned));

  const progressPercent = Math.min(
    Math.round((totalHours / requiredHours) * 100),
    100
  );

  // History entries matching the search box (all of them when it is empty)
  const matches = (opp) => matchesSearch(opp, search, OPPORTUNITY_SEARCH_FIELDS);
  const visibleCompleted = completed.filter(matches);
  const visibleMissed = missed.filter(matches);
  const noMatches = (
    <Typography sx={{ color: "#6B7280", textAlign: "center", mt: 5 }}>
      Nothing in this tab matches "{search}".
    </Typography>
  );

  return (
    <Box sx={{ height: "100vh", bgcolor: "#F5F5F7", display: "flex", gap: 2, paddingLeft: 3}}>
      
      {/* LEFT SIDEBAR */}
      <StudentSidebar active="completed" />

      {/* MAIN CONTENT - header, progress banner and tabs stay put; only the list
          below them scrolls (its own scroll area, not the whole page) */}
      <Box
        sx={{
          flex: 1,
          bgcolor: "#fff",
          borderRadius: "30px",
          p: 3.5,
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
        }}
      >
        {/* PAGE HEADER */}
        <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mb: 3, flexShrink: 0 }}>
          <Typography variant="h5" sx={{ fontWeight: 700 }}>
            Completed Opportunities
          </Typography>

          <SearchField value={search} onChange={setSearch} placeholder="Search history" />
        </Box>

        {loadError ? (
          <LoadError message={loadError} onRetry={fetchCompleted} />
        ) : (
        <>
        {/* LIVE HOURS TRACKER */}
        <Paper
          elevation={0}
          sx={{
            borderRadius: "24px",
            bgcolor: "#E8FFF1",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            px: 4,
            py: 3,
            mb: 4,
            flexShrink: 0,
          }}
        >
          <Box>
            <Typography variant="h4" sx={{ fontWeight: 800, mb: 1 }}>
              Your Service Progress
            </Typography>
            <Typography sx={{ color: "#4B5563" }}>
              You’ve completed {totalHours} of {requiredHours} required community service hours.
            </Typography>
            {transferStatus === "pending" && (
              <Typography variant="body2" sx={{ color: "#92400E", mt: 1 }}>
                Your transfer status is waiting for the Community Service office to confirm it. Until then
                the standard requirement applies.
              </Typography>
            )}
          </Box>

          {/* circular progress manually styled */} 
            <Box
            sx={{
                position: "relative",
                width: 120,
                height: 120,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
            }}
            >
            {/* Background Circle */}
            <CircularProgress
                variant="determinate"
                value={100}
                size={120}
                thickness={4}
                sx={{ color: "#E5E7EB" }} // light grey background
            />

            {/* Foreground Progress Arc */}
            <CircularProgress
                variant="determinate"
                value={progressPercent}
                size={120}
                thickness={4}
                sx={{
                color: "#0B3D2E", // blue like example
                position: "absolute",
                left: 0,
                }}
            />

            {/* Percentage Text */}
            <Box
                sx={{
                position: "absolute",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexDirection: "column",
                }}
            >
                <Typography
                sx={{ fontWeight: 700, fontSize: "1.4rem", color: "#111827" }}
                >
                {progressPercent}%
                </Typography>
            </Box>
            </Box>

        </Paper>

        {/* HISTORY TABS - same pattern as the faculty dashboard. The counts in the
            labels make missed opportunities visible without opening the tab. */}
        <Tabs
          value={tab}
          onChange={(e, v) => setTab(v)}
          sx={{ mb: 2, flexShrink: 0 }}
          textColor="primary"
          indicatorColor="primary"
          // The underline turns golden on the planner tab
          slotProps={{ indicator: { sx: tab === 2 ? { bgcolor: PLAN_GOLD } : {} } }}
        >
          <Tab label={`Completed (${completed.length})`} sx={{ fontWeight: 600, color: "green" }} />
          <Tab label={`Missed (${missed.length})`} sx={{ fontWeight: 600, color: "red" }} />
          <Tab label="Plan your hours" sx={{ fontWeight: 600, color: PLAN_GOLD, "&.Mui-selected": { color: PLAN_GOLD } }} />
        </Tabs>

        {/* SCROLL AREA: only this part moves */}
        <Box sx={{ flex: 1, minHeight: 0, overflowY: "auto", pr: 1, pt: 1 }}>
        {loading ? (
          <Box sx={{ display: "flex", justifyContent: "center", mt: 8 }}>
            <CircularProgress />
          </Box>
        ) : tab === 2 ? (
          /* ---------------- PLAN YOUR HOURS TAB (utils/serviceProgress.js) ---------------- */
          <HoursPlanner completed={totalHours} upcoming={upcomingHours} required={requiredHours} />
        ) : tab === 0 ? (
          /* ---------------- COMPLETED TAB ---------------- */
          completed.length === 0 ? (
            <Typography sx={{ color: "#6B7280", textAlign: "center", mt: 5 }}>
              You haven’t completed any service opportunities yet.
            </Typography>
          ) : visibleCompleted.length === 0 ? (
            noMatches
          ) : (
            visibleCompleted.map((opp) => {
              const id = opp.Opportunity_ID;
              const date = formatDate(opp.Date);
              const timeRange = formatTimeRange(opp.Start_Time, opp.End_Time);

              return (
                <Paper
                  key={id}
                  sx={{
                    borderRadius: "22px",
                    p: 2.5,
                    mb: 2,
                    bgcolor: "#ECFDF5",
                    boxShadow: "0 10px 30px rgba(16,185,129,0.12)",
                    border: "1px solid #A7F3D0",
                  }}
                >
                  <Box sx={{ display: "flex", justifyContent: "space-between", gap: 2 }}>
                    <Box sx={{ display: "flex", alignItems: "center", gap: 2.5 }}>
                      <Box
                        sx={{
                          width: 48,
                          height: 48,
                          borderRadius: "18px",
                          bgcolor: "#D1FAE5",
                          display: "flex",
                          justifyContent: "center",
                          alignItems: "center",
                        }}
                      >
                        <OpportunityTypeIcon type={opp.Type} />
                      </Box>

                      <Box>
                        <Typography sx={{ fontWeight: 700, color: "#065F46" }}>
                          {opp.Title}
                        </Typography>
                        <Typography variant="body2" sx={{ color: "#0F766E" }}>
                          By {opp.Person_In_Charge || "Faculty"} • {typeLabel(opp.Type)}
                        </Typography>
                      </Box>
                    </Box>

                    <Box sx={{ textAlign: "right" }}>
                      <Typography sx={{ fontWeight: 600, color: "#064E3B" }}>
                        {formatHours(opp.Hours_Earned)} earned
                      </Typography>
                      <Typography variant="body2" sx={{ color: "#0F766E" }}>
                        {date} • {timeRange}
                      </Typography>
                    </Box>
                  </Box>

                  <Divider sx={{ my: 2 }} />

                  <Typography sx={{ color: "#047857", mb: 1 }}>
                    {opp.Description}
                  </Typography>

                  <Typography variant="body2" sx={{ color: "#065F46" }}>
                    Location: {opp.Location || "N/A"}
                  </Typography>

                  <Typography variant="body2" sx={{ mt: 1, fontWeight: 700, color: "#059669" }}>
                    ✔ Completed
                  </Typography>
                </Paper>
              );
            })
          )
        ) : (
          /* ---------------- MISSED TAB (marked absent - 0 hours) ---------------- */
          missed.length === 0 ? (
            <Typography sx={{ color: "#6B7280", textAlign: "center", mt: 5 }}>
              No missed opportunities. Keep it up!
            </Typography>
          ) : visibleMissed.length === 0 ? (
            noMatches
          ) : (
            visibleMissed.map((opp) => {
              const id = opp.Opportunity_ID;
              // While faculty can still correct attendance, tell the student how to
              // get a mistaken "absent" fixed and by when
              const correctableUntil = attendanceCorrectableUntil(opp.Date);

              return (
                <Paper
                  key={id}
                  elevation={0}
                  sx={{
                    borderRadius: "22px",
                    p: 2.5,
                    mb: 2,
                    bgcolor: "#F9FAFB",
                    border: "1px solid #E5E7EB",
                  }}
                >
                  <Box sx={{ display: "flex", justifyContent: "space-between", gap: 2 }}>
                    <Box sx={{ display: "flex", alignItems: "center", gap: 2.5 }}>
                      <Box
                        sx={{
                          width: 48,
                          height: 48,
                          borderRadius: "18px",
                          bgcolor: "#F3F4F6",
                          display: "flex",
                          justifyContent: "center",
                          alignItems: "center",
                        }}
                      >
                        <OpportunityTypeIcon type={opp.Type} />
                      </Box>

                      <Box>
                        <Typography sx={{ fontWeight: 700, color: "#374151" }}>
                          {opp.Title}
                        </Typography>
                        <Typography variant="body2" sx={{ color: "#6B7280" }}>
                          By {opp.Person_In_Charge || "Faculty"} • {typeLabel(opp.Type)}
                        </Typography>
                      </Box>
                    </Box>

                    <Box sx={{ textAlign: "right" }}>
                      <Typography sx={{ fontWeight: 600, color: "#6B7280" }}>
                        0 hrs earned
                      </Typography>
                      <Typography variant="body2" sx={{ color: "#6B7280" }}>
                        {formatDate(opp.Date)} • {formatTimeRange(opp.Start_Time, opp.End_Time)}
                      </Typography>
                    </Box>
                  </Box>

                  <Divider sx={{ my: 2 }} />

                  <Typography variant="body2" sx={{ color: "#4B5563" }}>
                    Location: {opp.Location || "N/A"}
                  </Typography>

                  <Typography variant="body2" sx={{ mt: 1, fontWeight: 700, color: "#B91C1C" }}>
                    ✖ Missed
                  </Typography>

                  {correctableUntil && (
                    <Alert severity="info" sx={{ mt: 2 }}>
                      Think this is a mistake? Contact {opp.Person_In_Charge || "the faculty member in charge"} by{" "}
                      <strong>{formatDate(correctableUntil)}</strong> — they can correct your attendance until then.
                    </Alert>
                  )}
                </Paper>
              );
            })
          )
        )}
        </Box>
        </>
        )}
      </Box>
    </Box>
  );
}
