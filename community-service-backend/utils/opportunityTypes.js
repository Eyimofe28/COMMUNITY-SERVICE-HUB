// =============================================================================
// Opportunity types - the fixed list faculty choose from (Create / Edit form)
// -----------------------------------------------------------------------------
// The database stores the short key (e.g. "tutoring"), so a label can be renamed
// here without changing any data. Each type has an icon on the frontend
// (community-service-frontend/src/utils/opportunityTypes.js - keep the two lists
// in step).
//
// Adding a type: add it here AND in the frontend file. No migration is needed:
// the column is plain text and this list is what the API accepts.
//
// suggestType(title) guesses a type from keywords in the title. The form uses it
// to pre-select a type (faculty confirm or change it); the demo seed uses it too.
// Migration 007 used the same keywords to fill in existing opportunities.
// =============================================================================

const OPPORTUNITY_TYPES = [
    { key: "tutoring", label: "Tutoring & Education" },
    { key: "environment", label: "Environment & Cleanup" },
    { key: "campus", label: "Campus & Facilities" },
    { key: "food", label: "Food & Donations" },
    { key: "health", label: "Health & Wellness" },
    { key: "outreach", label: "Community Outreach" },
    { key: "events", label: "Events & Office Support" },
    { key: "other", label: "Other" },
];

const TYPE_KEYS = OPPORTUNITY_TYPES.map((t) => t.key);

// Checked in order; the first match wins. Each word matches at the START of a
// word in the title, so "recycl" matches "recycling" but "clean" does not match
// "unclean". Health comes before food so "Blood Drive" is health, not food.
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

function suggestType(title) {
    const text = String(title || "");
    const match = RULES.find(([, regex]) => regex.test(text));
    return match ? match[0] : "other";
}

const isValidType = (type) => TYPE_KEYS.includes(type);

module.exports = { OPPORTUNITY_TYPES, TYPE_KEYS, KEYWORD_RULES, suggestType, isValidType };
