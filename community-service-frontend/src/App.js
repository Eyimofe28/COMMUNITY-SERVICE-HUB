// src/App.js
// Page routes. Public pages (splash, welcome, login, signup) are open to anyone;
// every dashboard page is wrapped in <ProtectedRoute>, which requires a valid
// login session with the right role (see utils/ProtectedRoute.js).
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { ThemeProvider } from "@mui/material";
import theme from "./theme/theme";
import ProtectedRoute from "./utils/ProtectedRoute";
import { FeedbackProvider } from "./components/Feedback";

import Splash from "./pages/auth/Splash";
import Welcome from "./pages/auth/Welcome";
import Login from "./pages/auth/Login";
import Signup from "./pages/auth/Signup";
import RegisteredOpportunities from "./pages/student/RegisteredOpportunities";
import CompletedOpportunities from "./pages/student/CompletedOpportunities";
import StudentMessages from "./pages/student/StudentMessages";
import FacultyCreateOpportunity from "./pages/faculty/FacultyCreateOpportunity";
import FacultyMessages from "./pages/faculty/FacultyMessages";
import FacultyAttendance from "./pages/faculty/FacultyAttendance";

import StudentDashboard from "./pages/student/studentDashboard";
import FacultyDashboard from "./pages/faculty/FacultyDashboard";
import ApproverDashboard from "./pages/approver/ApproverDashboard";
import AdminStatistics from "./pages/admin/AdminStatistics";
import AdminSettings from "./pages/admin/AdminSettings";
import { AdminAccounts, AdminUsers, AdminOpportunities } from "./pages/admin/AdminPages";
import AdminStudentHours from "./pages/admin/AdminStudentHours";
import AdminData from "./pages/admin/AdminData";
import SettingsPage from "./pages/settings/SettingsPage";
import SetPassword from "./pages/auth/SetPassword";

// Shorthand: a page only the given roles may open
const only = (roles, page) => <ProtectedRoute roles={roles}>{page}</ProtectedRoute>;

function App() {
  return (
    <ThemeProvider theme={theme}>
      {/* Toast messages for action results on every page (components/Feedback.jsx) */}
      <FeedbackProvider>
      {/* PUBLIC_URL is "" locally and e.g. "/~username" when built for the school server */}
      <BrowserRouter basename={process.env.PUBLIC_URL}>
        <Routes>
          {/* Onboarding flow (public) */}
          <Route path="/" element={<Splash />} />
          <Route path="/welcome" element={<Welcome />} />
          <Route path="/login" element={<Login />} />
          <Route path="/signup" element={<Signup />} />
          {/* After an admin reset: choose your own password (A1) */}
          <Route path="/set-password" element={<SetPassword />} />

          {/* Student pages */}
          <Route path="/student/dashboard" element={only(["student"], <StudentDashboard />)} />
          <Route path="/student/registered" element={only(["student"], <RegisteredOpportunities />)} />
          <Route path="/student/completed" element={only(["student"], <CompletedOpportunities />)} />
          <Route path="/student/messages" element={only(["student"], <StudentMessages />)} />

          {/* Faculty pages. Approvers can open their own opportunities, messages and
              attendance too (they keep managing what they created before being
              promoted), but only faculty can create new opportunities. */}
          <Route path="/faculty/dashboard" element={only(["faculty", "approver"], <FacultyDashboard />)} />
          <Route path="/faculty/create" element={only(["faculty"], <FacultyCreateOpportunity />)} />
          {/* Edit a pending / edit + resubmit a rejected opportunity (F1, F2) */}
          <Route path="/faculty/edit/:id" element={only(["faculty", "approver"], <FacultyCreateOpportunity />)} />
          <Route path="/faculty/messages" element={only(["faculty", "approver"], <FacultyMessages />)} />
          <Route path="/faculty/attendance" element={only(["faculty", "approver"], <FacultyAttendance />)} />

          {/* Approver page */}
          <Route path="/approver/dashboard" element={only(["approver"], <ApproverDashboard />)} />

          {/* Settings (F3): account details + change password */}
          <Route path="/settings" element={only(["student", "faculty", "approver"], <SettingsPage />)} />

          {/* Admin page */}
          {/* Admin area: sidebar pages (components/admin/AdminLayout.jsx) */}
          <Route path="/admin/dashboard" element={only(["admin"], <AdminStatistics />)} />
          <Route path="/admin/accounts" element={only(["admin"], <AdminAccounts />)} />
          <Route path="/admin/users" element={only(["admin"], <AdminUsers />)} />
          <Route path="/admin/hours" element={only(["admin"], <AdminStudentHours />)} />
          <Route path="/admin/opportunities" element={only(["admin"], <AdminOpportunities />)} />
          <Route path="/admin/data" element={only(["admin"], <AdminData />)} />
          <Route path="/admin/settings" element={only(["admin"], <AdminSettings />)} />

          {/* Unknown address -> welcome page */}
          <Route path="*" element={<Navigate to="/welcome" replace />} />
        </Routes>
      </BrowserRouter>
      </FeedbackProvider>
    </ThemeProvider>
  );
}

export default App;
