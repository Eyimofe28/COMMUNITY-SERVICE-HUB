// =============================================================================
// Opportunity types (frontend) - must match the backend list in
// community-service-backend/utils/opportunityTypes.js
// -----------------------------------------------------------------------------
// The API stores and returns the short key (opp.Type, e.g. "tutoring"). This file
// turns it into a label; components/OpportunityTypeIcon.jsx gives its icon.
//
// suggestType(title) pre-selects a type on the Create Opportunity form from
// keywords in the title (same rules as the backend). Faculty confirm or change it.
// =============================================================================

export const OPPORTUNITY_TYPES = [
  { key: "tutoring", label: "Tutoring & Education" },
  { key: "environment", label: "Environment & Cleanup" },
  { key: "campus", label: "Campus & Facilities" },
  { key: "food", label: "Food & Donations" },
  { key: "health", label: "Health & Wellness" },
  { key: "outreach", label: "Community Outreach" },
  { key: "events", label: "Events & Office Support" },
  { key: "other", label: "Other" },
];

const LABELS = Object.fromEntries(OPPORTUNITY_TYPES.map((t) => [t.key, t.label]));

// "tutoring" -> "Tutoring & Education"; anything unknown -> "Other"
export const typeLabel = (key) => LABELS[key] || LABELS.other;

// Checked in order; first match wins; each word must start a word in the title
const KEYWORD_RULES = [
  ["health", ["health", "blood", "wellness", "fitness", "medical", "hospital", "nursing", "mental", "clinic"]],
  ["food", ["food", "meal", "pantry", "donat", "canned", "clothing", "coat", "toy drive", "soup"]],
  ["tutoring", ["tutor", "mentor", "reading", "homework", "literacy", "stem", "teach", "study", "math", "science"]],
  ["environment", ["clean", "litter", "recycl", "garden", "tree", "park", "beautif", "environment", "trash"]],
  ["campus", ["campus", "facilit", "maintenance", "move-in", "dorm", "residence"]],
  ["events", ["event", "festival", "fair", "office", "administrat", "homecoming", "usher", "registration", "conference"]],
  ["outreach", ["community", "volunteer", "outreach", "neighborhood", "church", "senior", "elderly", "youth", "habitat", "shelter"]],
];

const escape = (word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const RULES = KEYWORD_RULES.map(([type, words]) => [type, new RegExp(`\\b(${words.map(escape).join("|")})`, "i")]);

// A suggested type for a title, or "" when nothing matches (the form then
// leaves the choice to the faculty member instead of guessing "Other")
export function suggestType(title) {
  const match = RULES.find(([, regex]) => regex.test(title || ""));
  return match ? match[0] : "";
}
