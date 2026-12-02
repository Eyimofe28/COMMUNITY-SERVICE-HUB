// =============================================================================
// Help & FAQ - the help section of the Settings page
// -----------------------------------------------------------------------------
// Shows only the questions for the logged-in user's role:
//   student  -> registering, unregistering, hours, missed events, announcements
//   faculty  -> creating, editing / withdrawing / cancelling, announcements, attendance
//   approver -> the approver role (same text as the Approvals page card), then
//               the faculty questions about managing their own opportunities
// plus account questions for everyone.
//
// Keep the answers in step with the backend rules (utils/dates.js,
// opportunityController.js) and the User Manual. officeContact comes from
// GET /auth/me (set by an admin).
// =============================================================================

import { Accordion, AccordionSummary, AccordionDetails, Typography, Box } from "@mui/material";
import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";

import { APPROVER_CAN, APPROVER_CANNOT } from "./ApproverRole";
import { ATTENDANCE_EDIT_DAYS, MAX_DAYS_AHEAD } from "../utils/dates";
import { REQUIRED_HOURS } from "../utils/serviceProgress";

// Simple bullet list inside an answer
const List = ({ items }) => (
  <Box component="ul" sx={{ m: 0, pl: 2.5 }}>
    {items.map((text) => (
      <li key={text}>
        <Typography variant="body2" sx={{ color: "#374151", mb: 0.5 }}>
          {text}
        </Typography>
      </li>
    ))}
  </Box>
);

const P = ({ children }) => (
  <Typography variant="body2" sx={{ color: "#374151", mb: 1 }}>
    {children}
  </Typography>
);

// Student questions use the student's own requirement (req = { requiredHours, requirements })
const student = (req) => [
  {
    q: "How do I sign up for an opportunity?",
    a: (
      <P>
        Open your Dashboard. It lists every approved opportunity that hasn't started yet. Click one to see
        the details, then choose Register. If the opportunity has a limit, you'll see how many spots are left;
        full ones can't be joined.
      </P>
    ),
  },
  {
    q: "Can I unregister?",
    a: (
      <P>
        Yes, from Registered Opportunities, any time before the opportunity starts. If the faculty member or
        the Community Service office cancels it, it shows as cancelled with the reason, and you can remove it
        whenever you like.
      </P>
    ),
  },
  {
    q: "How do my service hours get counted?",
    a: (
      <P>
        After the opportunity, the faculty member in charge records attendance and the hours you served (up
        to the length of the opportunity). Those hours appear on your Service Progress page and count toward
        your {req.requiredHours}-hour requirement. The Community Service office can also see your hours
        record for graduation clearance; it is visible to admins only.
      </P>
    ),
  },
  {
    q: "I did service before using the portal. Can those hours count?",
    a: (
      <P>
        Yes, if the Community Service office can verify them. Bring your proof (for example a signed paper log)
        to the office. Once they have checked it, they add the hours to your record. They appear on Service
        Progress as "Credited hours" with the office's note and count toward your requirement like any other
        hours.
      </P>
    ),
  },
  {
    q: "How do I plan the hours I have left?",
    a: (
      <P>
        On Service Progress, open the "Plan your hours" tab. With your expected graduation set (Settings, Account)
        it counts your semesters left for you; otherwise choose them yourself. It then shows the hours you need
        each semester (remaining hours divided by semesters, rounded up to the next
        half hour). Enter the hours you can do per semester to see whether that pace is enough, and open
        "How this is calculated" to see the maths with your numbers.
      </P>
    ),
  },
  {
    q: "What if my graduation date changes?",
    a: (
      <P>
        Change your expected graduation in Settings (Account) whenever your plans change. Your hours plan updates
        straight away, and the Community Service office sees the change when it checks graduation clearance. If
        you move it earlier, check your plan: you may need more hours each semester.
      </P>
    ),
  },
  {
    q: "Why is an opportunity still under Registered after it happened?",
    a: (
      <P>
        The faculty member hasn't recorded attendance yet. Once they do, it moves to Service Progress, under
        Completed or Missed.
      </P>
    ),
  },
  {
    q: "I was marked as missed by mistake. What can I do?",
    a: (
      <P>
        Contact the faculty member in charge of the opportunity. They can correct attendance for up to{" "}
        {ATTENDANCE_EDIT_DAYS} days after the opportunity; the Missed tab shows the deadline.
      </P>
    ),
  },
  {
    q: "Where do I get updates about an opportunity?",
    a: (
      <P>
        On the Announcements page. Faculty post updates there for everyone registered. Announcements are
        one-way, so to ask a question, contact the faculty member directly.
      </P>
    ),
  },
  {
    q: "I'm a transfer student. How many hours do I need?",
    a: (
      <P>
        Transfer students need {req.requirements.transfer} hours instead of {req.requirements.standard}. Choose
        "Transfer student" when you sign up; the Community Service office confirms it, and until then the
        standard requirement applies. Your Service Progress page always shows the number that applies to you.
      </P>
    ),
  },
];

// Managing opportunities you own (faculty, and approvers for their earlier ones)
const MANAGE_OWN = [
  {
    q: "Can I change an opportunity after submitting it?",
    a: (
      <List
        items={[
          "Pending: edit it or withdraw it while it waits for review.",
          "Rejected: read the approver's reason, then Edit & Resubmit (it goes back to Pending) or withdraw it.",
          "Approved: it can no longer be edited, but you can cancel it before it starts. Give a reason; registered students see it.",
        ]}
      />
    ),
  },
  {
    q: "What if my opportunity isn't reviewed before its date?",
    a: (
      <P>
        Once its start time passes while it is still pending, it shows as Expired on your Dashboard. It can no
        longer be approved, so it leaves the approvers' queue. Choose Reschedule to give it a new date (it goes
        back for review as Pending), or withdraw it. Expired opportunities are never rejected automatically.
      </P>
    ),
  },
  {
    q: "How do announcements work?",
    a: (
      <P>
        Once an opportunity is approved, you can post announcements on the Announcements page. Everyone
        registered for it can read them. Students can't reply.
      </P>
    ),
  },
  {
    q: "When and how do I take attendance?",
    a: (
      <P>
        Attendance opens when the opportunity starts and stays open for {ATTENDANCE_EDIT_DAYS} days after its
        date. Mark each student present or absent and enter the hours served, in half-hour steps up to the
        opportunity's length. You can correct it any time in that window; students' totals are recalculated,
        never added twice.
      </P>
    ),
  },
];

const FACULTY_ONLY = [
  {
    q: "How do I create an opportunity?",
    a: (
      <>
        <P>Use Create Opportunity. The form checks these rules:</P>
        <List
          items={[
            "Choose a type (for example Tutoring & Education). It sets the icon students see and lets them search by type. A type is suggested from your title; change it if it doesn't fit.",
            `The date can be from tomorrow up to ${MAX_DAYS_AHEAD} days ahead.`,
            "Times run between 6:00 AM and 10:00 PM, in 30-minute steps.",
            "An opportunity lasts from 30 minutes to 12 hours; the length in hours is calculated for you.",
            "Max students is optional: leave it empty to allow up to the limit set by the Community Service office (150 unless they change it).",
          ]}
        />
        <P>New opportunities are Pending until an approver or administrator reviews them; students only see approved ones.</P>
      </>
    ),
  },
];

const APPROVER = [
  {
    q: "What does an approver do?",
    a: (
      <>
        <P>
          You review the community service opportunities other faculty members submit, so that only complete,
          appropriate opportunities reach students.
        </P>
        <Typography variant="subtitle2" sx={{ fontWeight: 700, color: "#047857" }}>
          You can
        </Typography>
        <List items={APPROVER_CAN} />
        <Typography variant="subtitle2" sx={{ fontWeight: 700, color: "#B91C1C", mt: 1 }}>
          You can't
        </Typography>
        <List items={APPROVER_CANNOT} />
      </>
    ),
  },
  {
    q: "Why do I see My Opportunities, Announcements and Attendance?",
    a: (
      <P>
        To finish running opportunities you created before you became an approver. Those pages show only your
        own opportunities. If you have none, they stay empty, and your work is on the Approvals page.
      </P>
    ),
  },
];

const account = (officeContact) => [
  {
    q: "I forgot my password. What do I do?",
    a: (
      <P>
        Contact {officeContact}. They'll give you a temporary password; log in with it and you'll be asked to
        choose your own straight away. The office never sees the password you choose.
      </P>
    ),
  },
  {
    q: "How do I change my name, email or department?",
    a: <P>These match official records, so they're changed for you. Contact {officeContact}.</P>,
  },
  {
    q: "What happens when I change my password?",
    a: (
      <P>
        You stay logged in here, and every other browser or device logged in to your account is signed out.
        Use this if you think someone else knows your password.
      </P>
    ),
  },
];

function questionsFor(role, officeContact, req) {
  if (role === "student") return [...student(req), ...account(officeContact)];
  if (role === "approver") return [...APPROVER, ...MANAGE_OWN, ...account(officeContact)];
  return [...FACULTY_ONLY, ...MANAGE_OWN, ...account(officeContact)];
}

export default function HelpFaq({
  role,
  officeContact = "the Community Service office",
  requiredHours = REQUIRED_HOURS,
  requirements = { standard: REQUIRED_HOURS, transfer: 40 },
}) {
  return (
    <Box>
      {questionsFor(role, officeContact, { requiredHours, requirements }).map(({ q, a }) => (
        <Accordion
          key={q}
          disableGutters
          elevation={0}
          sx={{ border: "1px solid #E5E7EB", borderRadius: "14px !important", mb: 1, "&:before": { display: "none" } }}
        >
          <AccordionSummary expandIcon={<ExpandMoreRoundedIcon />}>
            <Typography sx={{ fontWeight: 600 }}>{q}</Typography>
          </AccordionSummary>
          <AccordionDetails sx={{ pt: 0 }}>{a}</AccordionDetails>
        </Accordion>
      ))}
    </Box>
  );
}
