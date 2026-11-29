// =============================================================================
// Search helper (L1) - used with components/SearchField.jsx
// -----------------------------------------------------------------------------
// matchesSearch(item, query, fields) is true when every word of the query
// appears (ignoring case) in at least one of the listed fields. An empty query
// matches everything.
//
//   list.filter((opp) => matchesSearch(opp, search, OPPORTUNITY_SEARCH_FIELDS))
// =============================================================================

// The opportunity fields searched on most pages
export const OPPORTUNITY_SEARCH_FIELDS = ["Title", "Description", "Location", "Person_In_Charge"];

export function matchesSearch(item, query, fields) {
  const words = (query || "").toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;

  const text = fields
    .map((field) => item[field])
    .filter((value) => value !== null && value !== undefined)
    .join(" ")
    .toLowerCase();

  return words.every((word) => text.includes(word));
}
