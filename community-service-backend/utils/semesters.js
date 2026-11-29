// =============================================================================
// Academic periods for the statistics dashboard
// -----------------------------------------------------------------------------
// A semester is chosen by the opportunity's date (campus calendar):
//   Spring = January - May    Summer = June - July    Fall = August - December
// Period keys: "fall-2026", "spring-2027", ... or "all" (all time).
// Change TERMS if the office uses different dates.
// =============================================================================

const { todayOnCampus } = require("./dates");

const TERMS = [
    { key: "spring", label: "Spring", start: "01-01", end: "05-31" },
    { key: "summer", label: "Summer", start: "06-01", end: "07-31" },
    { key: "fall", label: "Fall", start: "08-01", end: "12-31" },
];

const ALL_TIME = { key: "all", label: "All time", start: null, end: null };

// "fall-2026" -> { key, label: "Fall 2026", term, year, start: "2026-08-01", end: "2026-12-31" }
// "all" -> ALL_TIME; anything else -> null
function parsePeriod(key) {
    if (key === "all") return ALL_TIME;
    const match = /^(spring|summer|fall)-(\d{4})$/.exec(String(key || ""));
    if (!match) return null;
    const term = TERMS.find((t) => t.key === match[1]);
    const year = Number(match[2]);
    if (year < 2000 || year > 2100) return null;
    return {
        key: `${term.key}-${year}`,
        label: `${term.label} ${year}`,
        term: term.key,
        year,
        start: `${year}-${term.start}`,
        end: `${year}-${term.end}`,
    };
}

// The semester a "YYYY-MM-DD" date falls in
function periodOf(ymd) {
    const year = Number(ymd.slice(0, 4));
    const monthDay = ymd.slice(5, 10);
    const term = TERMS.find((t) => monthDay >= t.start && monthDay <= t.end);
    return parsePeriod(`${term.key}-${year}`);
}

// The semester before (Fall 2026 -> Summer 2026 -> Spring 2026 -> Fall 2025); none for "all"
function previousPeriod(period) {
    if (!period || period.key === "all") return null;
    const index = TERMS.findIndex((t) => t.key === period.term);
    return index > 0
        ? parsePeriod(`${TERMS[index - 1].key}-${period.year}`)
        : parsePeriod(`${TERMS[TERMS.length - 1].key}-${period.year - 1}`);
}

const currentPeriod = () => periodOf(todayOnCampus());

// Newest first: fall before summer before spring within a year
function sortPeriodsNewestFirst(periods) {
    const order = (p) => p.year * 10 + TERMS.findIndex((t) => t.key === p.term);
    return [...periods].sort((a, b) => order(b) - order(a));
}

module.exports = { TERMS, ALL_TIME, parsePeriod, periodOf, previousPeriod, currentPeriod, sortPeriodsNewestFirst };
