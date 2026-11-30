// =============================================================================
// Expected graduation term: rules and calculations (G1)
// -----------------------------------------------------------------------------
// A graduation term is a season (Spring or Fall) and a year, e.g. Spring 2027.
// Semesters follow the admin-set months (utils/semesters.js), so "now" is
// always Spring, Summer or Fall of the current year.
//
// Rules
//   - Students may pick from the current semester (the coming Fall if it is
//     Summer now) up to YEARS_AHEAD years ahead. Admins correcting a record
//     may also pick a past term.
//   - Both parts or neither: null = "not set".
//
// Calculations (shared by the planner, Student Hours and the dashboard)
//   semesters left S = Spring and Fall semesters from the current one up to
//     and including the graduation term (Summers only with includeSummer).
//     A term that has ended gives S = 0 and passed = true.
//   hours still needed R = max(0, required - completed)
//   at risk  <=>  R > 0, term not passed, and R / S > the admin-set limit
// These are counts and simple arithmetic - no estimates are involved.
// =============================================================================

const { buildTerms, periodOf } = require("./semesters");
const { todayOnCampus } = require("./dates");

const SEASONS = ["Spring", "Fall"];
const YEARS_AHEAD = 6;
const MIN_YEAR = 2000;
// Students who recently moved into or out of a term are marked for this long
const RECENT_MOVE_DAYS = 60;

// Position of a semester on one timeline: three per year, in calendar order
const ORDER = { spring: 0, summer: 1, fall: 2 };
const position = (termKey, year) => year * 3 + ORDER[termKey];

// { season, year, key: "spring-2027", label: "Spring 2027" } or null when not set
function gradTerm(season, year) {
    if (!season || !year) return null;
    return { season, year: Number(year), key: `${season.toLowerCase()}-${year}`, label: `${season} ${year}` };
}

// The current semester ({ term: "spring" | "summer" | "fall", year })
const currentSemester = (bounds, today = todayOnCampus()) => periodOf(today, buildTerms(bounds));

// Earliest term a student may pick: this semester, or the coming Fall in Summer
function earliestTerm(bounds, today = todayOnCampus()) {
    const now = currentSemester(bounds, today);
    return gradTerm(now.term === "spring" ? "Spring" : "Fall", now.year);
}

// Error message, or null when valid. season/year both null = clear the term.
function validateGradTerm(season, year, { bounds, admin = false, today = todayOnCampus() } = {}) {
    if (season === null && year === null) return null;
    if (!SEASONS.includes(season)) return 'Graduation season must be "Spring" or "Fall".';
    if (!Number.isInteger(year)) return "Graduation year must be a whole number.";
    const now = currentSemester(bounds, today);
    if (year > now.year + YEARS_AHEAD) return `Graduation year can be at most ${now.year + YEARS_AHEAD}.`;
    if (admin) {
        return year < MIN_YEAR ? `Graduation year must be ${MIN_YEAR} or later.` : null;
    }
    const earliest = earliestTerm(bounds, today);
    if (position(season.toLowerCase(), year) < position(earliest.season.toLowerCase(), earliest.year)) {
        return `Choose ${earliest.label} or later.`;
    }
    return null;
}

// The terms a student may pick, earliest first: [{ season, year, key, label }]
function studentTermOptions(bounds, today = todayOnCampus()) {
    const earliest = earliestTerm(bounds, today);
    const lastYear = currentSemester(bounds, today).year + YEARS_AHEAD;
    const options = [];
    for (let year = earliest.year; year <= lastYear; year++) {
        for (const season of SEASONS) {
            if (year === earliest.year && season === "Spring" && earliest.season === "Fall") continue;
            options.push(gradTerm(season, year));
        }
    }
    return options;
}

// { left, passed }: semesters from the current one through the graduation term
function semestersLeft(term, { bounds, includeSummer = false, today = todayOnCampus() } = {}) {
    if (!term) return { left: null, passed: false };
    const now = currentSemester(bounds, today);
    const from = position(now.term, now.year);
    const to = position(term.season.toLowerCase(), term.year);
    if (to < from) return { left: 0, passed: true };
    let left = 0;
    for (let p = from; p <= to; p++) {
        if (p % 3 !== ORDER.summer || includeSummer) left++;
    }
    return { left, passed: false };
}

// Hours still needed, hours needed per remaining semester and the at-risk flag
function riskOf({ hours, required, term, limit, bounds, today = todayOnCampus() }) {
    const remaining = Math.max(0, required - hours);
    const { left, passed } = semestersLeft(term, { bounds, today });
    const perSemester = term && !passed && left > 0 ? Math.round((remaining / left) * 10) / 10 : null;
    return {
        remaining,
        semestersLeft: left,
        termPassed: passed && remaining > 0,
        perSemester,
        atRisk: perSemester !== null && remaining > 0 && perSemester > limit,
    };
}

module.exports = {
    SEASONS,
    YEARS_AHEAD,
    MIN_YEAR,
    RECENT_MOVE_DAYS,
    gradTerm,
    earliestTerm,
    studentTermOptions,
    validateGradTerm,
    semestersLeft,
    riskOf,
    position,
};
