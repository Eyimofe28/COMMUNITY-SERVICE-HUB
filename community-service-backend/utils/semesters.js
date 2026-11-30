// =============================================================================
// Academic periods for the statistics dashboard
// -----------------------------------------------------------------------------
// A semester is chosen by the opportunity's date. The three terms always run
// in this order and together cover the whole year with no gaps or overlaps:
//   Spring = January .. springEndMonth
//   Summer = springEndMonth + 1 .. summerEndMonth
//   Fall   = summerEndMonth + 1 .. December
// Admins choose the two boundaries on the Settings page (app_settings
// "semester_bounds", e.g. "5,7" = Spring Jan-May, Summer Jun-Jul, Fall Aug-Dec,
// the default). Every function takes the terms from buildTerms(); without
// them it uses the default.
// Period keys: "fall-2026", "spring-2027", ... or "all" (all time).
// =============================================================================

const { todayOnCampus } = require("./dates");

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DEFAULT_BOUNDS = { springEndMonth: 5, summerEndMonth: 7 };

const pad = (n) => String(n).padStart(2, "0");
// Last day of a month ("MM-DD"); February as 29 so a leap day is never left out
const lastDay = (month) => `${pad(month)}-${pad([31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1])}`;

// Valid boundaries: Spring ends before Summer ends, Summer before December,
// so every term has at least one month
const isValidBounds = ({ springEndMonth, summerEndMonth } = {}) =>
    Number.isInteger(springEndMonth) &&
    Number.isInteger(summerEndMonth) &&
    springEndMonth >= 1 &&
    springEndMonth < summerEndMonth &&
    summerEndMonth <= 11;

// The three terms with their month-day ranges, from the two boundaries
function buildTerms(bounds = DEFAULT_BOUNDS) {
    const b = isValidBounds(bounds) ? bounds : DEFAULT_BOUNDS;
    return [
        { key: "spring", label: "Spring", startMonth: 1, endMonth: b.springEndMonth },
        { key: "summer", label: "Summer", startMonth: b.springEndMonth + 1, endMonth: b.summerEndMonth },
        { key: "fall", label: "Fall", startMonth: b.summerEndMonth + 1, endMonth: 12 },
    ].map((t) => ({ ...t, start: `${pad(t.startMonth)}-01`, end: lastDay(t.endMonth) }));
}

const TERMS = buildTerms();
const ALL_TIME = { key: "all", label: "All time", start: null, end: null };

// "fall-2026" -> { key, label: "Fall 2026", term, year, start: "2026-08-01", end: "2026-12-31" }
// "all" -> ALL_TIME; anything else -> null
function parsePeriod(key, terms = TERMS) {
    if (!Array.isArray(terms)) terms = TERMS; // e.g. called through Array.map (index as 2nd argument)
    if (key === "all") return ALL_TIME;
    const match = /^(spring|summer|fall)-(\d{4})$/.exec(String(key || ""));
    if (!match) return null;
    const term = terms.find((t) => t.key === match[1]);
    const year = Number(match[2]);
    if (year < 2000 || year > 2100) return null;
    // February's end is the 28th outside leap years
    const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
    const end = term.end === "02-29" && !leap ? "02-28" : term.end;
    return {
        key: `${term.key}-${year}`,
        label: `${term.label} ${year}`,
        term: term.key,
        year,
        start: `${year}-${term.start}`,
        end: `${year}-${end}`,
    };
}

// The semester a "YYYY-MM-DD" date falls in
function periodOf(ymd, terms = TERMS) {
    const year = Number(ymd.slice(0, 4));
    const month = Number(ymd.slice(5, 7));
    const term = terms.find((t) => month >= t.startMonth && month <= t.endMonth);
    return parsePeriod(`${term.key}-${year}`, terms);
}

// The semester before (Fall 2026 -> Summer 2026 -> Spring 2026 -> Fall 2025); none for "all"
function previousPeriod(period, terms = TERMS) {
    if (!period || period.key === "all") return null;
    const index = terms.findIndex((t) => t.key === period.term);
    return index > 0
        ? parsePeriod(`${terms[index - 1].key}-${period.year}`, terms)
        : parsePeriod(`${terms[terms.length - 1].key}-${period.year - 1}`, terms);
}

const currentPeriod = (terms = TERMS) => periodOf(todayOnCampus(), terms);

// Newest first: fall before summer before spring within a year
function sortPeriodsNewestFirst(periods) {
    const order = (p) => p.year * 10 + ["spring", "summer", "fall"].indexOf(p.term);
    return [...periods].sort((a, b) => order(b) - order(a));
}

module.exports = {
    MONTHS,
    DEFAULT_BOUNDS,
    TERMS,
    ALL_TIME,
    buildTerms,
    isValidBounds,
    parsePeriod,
    periodOf,
    previousPeriod,
    currentPeriod,
    sortPeriodsNewestFirst,
};
